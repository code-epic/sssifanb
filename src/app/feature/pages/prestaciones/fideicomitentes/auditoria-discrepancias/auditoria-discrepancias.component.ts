import {
  Component,
  OnInit,
  OnChanges,
  SimpleChanges,
  ChangeDetectionStrategy,
  ViewChild,
  TemplateRef,
  Input,
  Output,
  EventEmitter,
  ChangeDetectorRef,
  HostListener,
} from "@angular/core";
import { BehaviorSubject, Observable, combineLatest, firstValueFrom } from "rxjs";
import { map, debounceTime, distinctUntilChanged } from "rxjs/operators";
import { CdkVirtualScrollViewport } from "@angular/cdk/scrolling";
import { NgbModal } from "@ng-bootstrap/ng-bootstrap";
import Swal from "sweetalert2";
import { ApiService } from "src/app/core/services/api.service";
import { FileService } from "src/app/core/services/file.service";
import { LoginService } from "src/app/core/services/login/login.service";
import { UtilService } from "src/app/core/services/util/util.service";
import { environment } from "src/environments/environment";
import { ZstdCodec } from "zstd-codec";

export type DecisionCampo = "PENDIENTE" | "ACEPTAR" | "RECHAZAR";
export type EstadoReporteExpediente =
  | "SIN_REPORTE"
  | "REPORTADO_PARCIAL"
  | "REPORTADO_TOTAL";

export interface IDiferenciaCampo {
  campo: string;
  etiqueta: string;
  origenCSV: string;
  sistemaGRPC: string;
  carpeta: string;
  decision: DecisionCampo;
  reportado?: boolean;
  motivoReporte?: string;
  aceptado?: boolean;
}

export interface ICampoRechazado {
  campo: string;
  etiqueta: string;
  valor_csv: string;
  valor_sssifanb: string;
  carpeta: string;
}

export interface IRechazoDiscrepancia {
  id: string;
  usuario: string;
  fecha: string;
  linea_base: string;
  cedula: string;
  status: string;
  componente: string;
  motivo: string;
  tipo_rechazo?: "TOTAL" | "PARCIAL";
  campos_rechazados?: ICampoRechazado[];
  estado_envio?: "BORRADOR" | "NOTIFICADO";
  lote_auditoria_id?: string;
  fecha_notificacion?: string;
  observacion_lote?: string;
  leido_componente?: boolean;
  fecha_lectura?: string;
  usuario_componente?: string;
  archivo_respaldo?: string;
}

export interface Discrepancia {
  id: string;
  cedula: string;
  status: string;
  grupoValidacion: string;
  categorias: string[];
  esMultiInconsistencia: boolean;
  fechaOperacion: string;
  anioReconocido: number;
  grado: string;
  diferencias: IDiferenciaCampo[];
  linea: string;
  rawCSV?: string;
  parametro: string;
  detalles: any;
  casos: string;
  estatus: number;
  motivo?: any;
  reportado?: boolean;
  estadoReporte?: EstadoReporteExpediente;
  totalCamposReportados?: number;
  reporteInfo?: IRechazoDiscrepancia | null;
  reportesAsociados?: IRechazoDiscrepancia[];
}

@Component({
  selector: "app-auditoria-discrepancias",
  templateUrl: "./auditoria-discrepancias.component.html",
  styleUrls: ["./auditoria-discrepancias.component.scss"],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuditoriaDiscrepanciasComponent implements OnInit, OnChanges {
  @ViewChild(CdkVirtualScrollViewport) viewport!: CdkVirtualScrollViewport;
  @ViewChild("modalRechazarCambios") modalRechazarCambios!: TemplateRef<unknown>;
  @ViewChild("modalActualizarCambios") modalActualizarCambios!: TemplateRef<unknown>;
  @ViewChild("modalFinalizarAnalisis") modalFinalizarAnalisis!: TemplateRef<unknown>;
  @Input() componenteSeleccionado: string = "";
  @Output() volver = new EventEmitter<void>();

  // Estado de rechazos sincronizados desde err-fideicomitentes
  private rechazosReportados: IRechazoDiscrepancia[] = [];

  // Estado del modal de cierre y notificación al componente
  public observacionCierreLote: string = "";
  public palabrasObservacionCierre: number = 0;
  public enviandoCierreAuditoria: boolean = false;
  public resumenCierreAuditoria = {
    totalExpedientes: 0,
    totalRechazosBorrador: 0,
    rechazosTotales: 0,
    rechazosParciales: 0,
    pendientesSinDecision: 0,
  };

  // Estado del modal de rechazo
  public readonly maxCaracteresMotivo: number = 256;
  public registroRechazo: Discrepancia | null = null;
  public camposRechazoSeleccionados: IDiferenciaCampo[] = [];
  public cedulaRechazoExtraida: string = "";
  public motivoRechazo: string = "";
  public totalPalabrasMotivo: number = 0;
  public motivoTocado: boolean = false;
  public enviandoRechazo: boolean = false;

  // Estado del modal de actualización
  public registroActualizar: Discrepancia | null = null;
  public camposActualizarSeleccionados: IDiferenciaCampo[] = [];
  public cedulaActualizarExtraida: string = "";
  public esActualizacionParcial: boolean = false;

  // Filtro interno de categoría en panel de detalle (para expedientes con múltiples inconsistencias)
  public activeCategoryFilter: string = "TODAS";

  // State Management (Optimized for 1,000+ records)
  private registrosSubject = new BehaviorSubject<Discrepancia[]>([]);
  private searchSubject = new BehaviorSubject<string>("");
  private filterGroupSubject = new BehaviorSubject<string>("TODOS");

  public registros$: Observable<Discrepancia[]>;
  public activeRecordId: string | null = null;
  public activeRecord: Discrepancia | null = null;
  public kpis = {
    total: 0,
    conDiscrepancias: 0,
    multiples: 0,
    fechas: 0,
    reconocimiento: 0,
    grados: 0,
    familia: 0,
    profesion: 0,
    nuevo: 0,
    reincorporados: 0,
    paralizados: 0,
    cambioComponente: 0,
    retirados: 0,
  };
  public isLoadingData: boolean = true;

  // Folder Navigation State
  public currentFolder: string | null = null;
  public selectedFolderId: string | null = null;

  public navigationFolders = [
    {
      id: "MULTIPLES",
      name: "Múltiples Inconsistencias",
      icon: "fa-layer-group",
      color: "#0ea5e9",
      count: 0,
    },
    {
      id: "NUEVO",
      name: "Nuevos",
      icon: "fa-user-plus",
      color: "#3b82f6",
      count: 0,
    },
    {
      id: "REINCORPORADOS",
      name: "Reincorporados",
      icon: "fa-user-check",
      color: "#14b8a6",
      count: 0,
    },
    {
      id: "PARALIZADOS",
      name: "Paralizados",
      icon: "fa-user-slash",
      color: "#f43f5e",
      count: 0,
    },
    {
      id: "CAMBIO_COMPONENTE",
      name: "Cambio de Componente",
      icon: "fa-exchange-alt",
      color: "#8b5cf6",
      count: 0,
    },
    {
      id: "RETIRADOS",
      name: "Retirados",
      icon: "fa-user-minus",
      color: "#94a3b8",
      count: 0,
    },
    {
      id: "FECHAS",
      name: "Fechas",
      icon: "fa-calendar-times",
      color: "#6366f1",
      count: 0,
    },
    {
      id: "GRADOS",
      name: "Grados",
      icon: "fa-medal",
      color: "#eab308",
      count: 0,
    },
    {
      id: "TIEMPO_RECONOCIDO",
      name: "T. Reconocido",
      icon: "fa-history",
      color: "#10b981",
      count: 0,
    },
    {
      id: "FAMILIA",
      name: "Carga Familiar",
      icon: "fa-users",
      color: "#ec4899",
      count: 0,
    },
    {
      id: "PROFESION",
      name: "Profesión",
      icon: "fa-user-md",
      color: "#f97316",
      count: 0,
    },
    {
      id: "TODOS",
      name: "Todas las Discrepancias",
      icon: "fa-folder-open",
      color: "#64748b",
      count: 0,
    },
  ];

  constructor(
    private apiService: ApiService,
    private fileService: FileService,
    private cdr: ChangeDetectorRef,
    private modalService: NgbModal,
    private loginService: LoginService,
    private utilService: UtilService,
  ) {
    // Pipeline Reactivo para Búsqueda y Filtrado
    this.registros$ = combineLatest([
      this.registrosSubject,
      this.searchSubject.pipe(debounceTime(300), distinctUntilChanged()),
      this.filterGroupSubject,
    ]).pipe(
      map(([registros, search, group]) => {
        let filtered = registros;
        if (group === "MULTIPLES") {
          filtered = filtered.filter((r) => r.esMultiInconsistencia);
        } else if (group !== "TODOS") {
          filtered = filtered.filter(
            (r) =>
              r.categorias.includes(group) || r.grupoValidacion.includes(group),
          );
        }
        if (search) {
          const s = search.toLowerCase();
          filtered = filtered.filter((r) => {
            const matchCedula = r.cedula.includes(search);
            const matchGrupo = r.grupoValidacion.toLowerCase().includes(s);
            const matchEtiquetas = r.diferencias.some(
              (d) =>
                d.etiqueta.toLowerCase().includes(s) ||
                d.campo.toLowerCase().includes(s),
            );
            return matchCedula || matchGrupo || matchEtiquetas;
          });
        }
        this.calculateKPIs(filtered);
        return filtered;
      }),
    );

    // Keep the observable active so calculateKPIs runs even when currentFolder is null (Level 0)
    this.registros$.subscribe(() => {
      this.cdr.markForCheck(); // Update the view with the new counts
    });
  }

  ngOnInit(): void {
    this.loadAllData();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (
      changes["componenteSeleccionado"] &&
      !changes["componenteSeleccionado"].firstChange
    ) {
      this.loadAllData();
    }
  }

  public async loadAllData() {
    this.isLoadingData = true;
    this.rechazosReportados = [];
    this.registrosSubject.next([]); // Limpiar data anterior
    this.activeRecordId = null;
    this.activeRecord = null;
    this.cdr.markForCheck();

    try {
      // Ejecutar consultas y streams en paralelo al seleccionar componente
      await Promise.all([
        this.loadRechazosReportados(),
        this.loadPendingData(),
        this.LoadDataDiscrepacia(),
      ]);
      this.sincronizarRechazosReportados();
    } catch (error) {
      console.error("Error al cargar datos combinados:", error);
    } finally {
      this.isLoadingData = false;
      this.cdr.markForCheck();
    }
  }

  public async loadRechazosReportados(): Promise<void> {
    const codigoComponente = this.getCodigoComponenteNormalizado();
    if (!codigoComponente || codigoComponente === "N/A") {
      this.rechazosReportados = [];
      return;
    }

    const payload = {
      funcion: environment.funcion.CONSULTAR_RECHAZOS_FIDEICOMITENTES,
      parametros: codigoComponente,
    };

    try {
      const data: any = await firstValueFrom(
        this.apiService.post("crud", payload),
      );
      let rawList: any[] = [];

      if (Array.isArray(data)) {
        rawList = data;
      } else if (data && Array.isArray(data["err-fideicomitentes"])) {
        rawList = data["err-fideicomitentes"];
      } else if (data && Array.isArray(data.Cuerpo)) {
        rawList = data.Cuerpo;
      } else if (
        data &&
        data.Cuerpo &&
        Array.isArray(data.Cuerpo["err-fideicomitentes"])
      ) {
        rawList = data.Cuerpo["err-fideicomitentes"];
      } else if (
        data &&
        typeof data === "object" &&
        (data.cedula || data.linea_base)
      ) {
        rawList = [data];
      }

      this.rechazosReportados = rawList
        .filter((item) => item && (item.cedula || item.linea_base || item.linea))
        .map((item) => {
          const lineaBase = String(
            item.linea_base || item.rawCSV || item.linea || "",
          ).trim();
          const cedula = this.extraerCedulaDeLineaBase(
            lineaBase,
            String(item.cedula || ""),
          );
          const camposRechazados: ICampoRechazado[] | undefined = Array.isArray(
            item.campos_rechazados,
          )
            ? item.campos_rechazados.map((c: any) => ({
              campo: String(c.campo || ""),
              etiqueta: String(c.etiqueta || this.formatEtiqueta(c.campo || "")),
              valor_csv: String(c.valor_csv ?? ""),
              valor_sssifanb: String(c.valor_sssifanb ?? ""),
              carpeta: String(c.carpeta || this.getCarpetaPorCampo(c.campo || "")),
            }))
            : undefined;
          const tipoRechazo: "TOTAL" | "PARCIAL" | undefined =
            item.tipo_rechazo === "PARCIAL" || item.tipo_rechazo === "TOTAL"
              ? item.tipo_rechazo
              : camposRechazados && camposRechazados.length > 0
                ? "PARCIAL"
                : undefined;

          const estadoEnvio: "BORRADOR" | "NOTIFICADO" | undefined =
            item.estado_envio === "BORRADOR" || item.estado_envio === "NOTIFICADO"
              ? item.estado_envio
              : undefined;

          return {
            id: String(item.id || ""),
            usuario: String(item.usuario || "SISTEMA"),
            fecha: String(item.fecha || ""),
            linea_base: lineaBase,
            cedula: cedula,
            status: String(item.status || "RECHAZADO"),
            componente: String(item.componente || codigoComponente),
            motivo: String(item.motivo || ""),
            tipo_rechazo: tipoRechazo,
            campos_rechazados: camposRechazados,
            estado_envio: estadoEnvio,
            lote_auditoria_id: item.lote_auditoria_id
              ? String(item.lote_auditoria_id)
              : undefined,
            fecha_notificacion: item.fecha_notificacion
              ? String(item.fecha_notificacion)
              : undefined,
            observacion_lote: item.observacion_lote
              ? String(item.observacion_lote)
              : undefined,
            leido_componente:
              typeof item.leido_componente === "boolean"
                ? item.leido_componente
                : undefined,
            fecha_lectura: item.fecha_lectura
              ? String(item.fecha_lectura)
              : undefined,
            usuario_componente: item.usuario_componente
              ? String(item.usuario_componente)
              : undefined,
            archivo_respaldo: item.archivo_respaldo
              ? String(item.archivo_respaldo)
              : undefined,
          };
        });

      this.sincronizarRechazosReportados();
    } catch (error) {
      console.error(
        "[Auditoría Discrepancias] Error al consultar IPSFA_CRechazosFideicomitentes:",
        error,
      );
      this.rechazosReportados = [];
    }
  }

  private buscarRechazosReportados(
    cedula: string,
    lineaBase: string,
  ): IRechazoDiscrepancia[] {
    if (!this.rechazosReportados.length) return [];
    const cedNorm = (cedula || "").trim();
    const lineaNorm = (lineaBase || "").trim();

    return this.rechazosReportados.filter((rep) => {
      const repCed = (rep.cedula || "").trim();
      const repLinea = (rep.linea_base || "").trim();

      if (lineaNorm && repLinea) {
        return repCed === cedNorm && repLinea === lineaNorm;
      }
      return cedNorm !== "" && repCed === cedNorm;
    });
  }

  private sincronizarRechazosReportados(): void {
    const actuales = this.registrosSubject.value;
    if (!actuales.length) return;

    const sincronizados = actuales.map((registro) => {
      const lineaBase = this.getLineaBaseRegistro(registro);
      const cedula = this.extraerCedulaDeLineaBase(lineaBase, registro.cedula);
      const matches = this.buscarRechazosReportados(cedula, lineaBase);

      if (!matches.length) {
        return {
          ...registro,
          reportado: false,
          estadoReporte: "SIN_REPORTE" as EstadoReporteExpediente,
          totalCamposReportados: 0,
          reporteInfo: null,
          reportesAsociados: [],
          diferencias: registro.diferencias.map((d) => ({
            ...d,
            reportado: false,
            motivoReporte: undefined,
          })),
        };
      }

      const reporteTotal = matches.find(
        (m) =>
          m.tipo_rechazo === "TOTAL" ||
          !m.campos_rechazados ||
          m.campos_rechazados.length === 0,
      );

      if (reporteTotal) {
        return {
          ...registro,
          reportado: true,
          estadoReporte: "REPORTADO_TOTAL" as EstadoReporteExpediente,
          totalCamposReportados: registro.diferencias.length,
          reporteInfo: reporteTotal,
          reportesAsociados: matches,
          diferencias: registro.diferencias.map((d) => ({
            ...d,
            reportado: true,
            motivoReporte: reporteTotal.motivo,
            decision: d.decision === "RECHAZAR" ? "PENDIENTE" : d.decision,
          })),
        };
      }

      // Reportes parciales por campo específico
      const motivosPorCampo = new Map<string, string>();
      matches.forEach((m) => {
        (m.campos_rechazados || []).forEach((c) => {
          if (c.campo) {
            motivosPorCampo.set(c.campo, m.motivo);
          }
        });
      });

      const diferenciasActualizadas: IDiferenciaCampo[] =
        registro.diferencias.map((d) => {
          const isCampoReportado = motivosPorCampo.has(d.campo);
          return {
            ...d,
            reportado: isCampoReportado,
            motivoReporte: isCampoReportado
              ? motivosPorCampo.get(d.campo)
              : undefined,
            decision:
              isCampoReportado && d.decision === "RECHAZAR"
                ? "PENDIENTE"
                : d.decision,
          };
        });

      const totalReportados = diferenciasActualizadas.filter(
        (d) => d.reportado,
      ).length;
      const todosReportados =
        diferenciasActualizadas.length > 0 &&
        totalReportados >= diferenciasActualizadas.length;
      const ultimoReporte = matches[matches.length - 1];

      return {
        ...registro,
        reportado: todosReportados,
        estadoReporte: (todosReportados
          ? "REPORTADO_TOTAL"
          : totalReportados > 0
            ? "REPORTADO_PARCIAL"
            : "SIN_REPORTE") as EstadoReporteExpediente,
        totalCamposReportados: totalReportados,
        reporteInfo: ultimoReporte,
        reportesAsociados: matches,
        diferencias: diferenciasActualizadas,
      };
    });

    this.registrosSubject.next(sincronizados);
    if (this.activeRecordId) {
      this.activeRecord =
        sincronizados.find((r) => r.id === this.activeRecordId) || null;
    }
    this.cdr.markForCheck();
  }

  private fusionarRegistrosPorCedula(
    existentes: Discrepancia[],
    nuevos: Discrepancia[],
  ): Discrepancia[] {
    const mapa = new Map<string, Discrepancia>();

    const incorporar = (reg: Discrepancia) => {
      const clave = (reg.cedula || reg.id || "").trim();
      const previo = mapa.get(clave);
      if (!previo) {
        mapa.set(clave, reg);
        return;
      }

      const categoriasUnidas = Array.from(
        new Set([...(previo.categorias || []), ...(reg.categorias || [])]),
      );

      const mapaDiferencias = new Map<string, IDiferenciaCampo>();
      previo.diferencias.forEach((d) => mapaDiferencias.set(d.campo, d));
      reg.diferencias.forEach((d) => {
        if (!mapaDiferencias.has(d.campo)) {
          mapaDiferencias.set(d.campo, d);
        }
      });

      const diferenciasUnidas = Array.from(mapaDiferencias.values());
      const lineaFinal =
        (previo.casos && previo.linea) ||
        (reg.casos && reg.linea) ||
        previo.linea ||
        reg.linea ||
        "";
      const rawCSVFinal =
        (previo.casos && previo.rawCSV) ||
        (reg.casos && reg.rawCSV) ||
        previo.rawCSV ||
        reg.rawCSV ||
        lineaFinal;
      const grupoFinal =
        categoriasUnidas.length > 0
          ? categoriasUnidas.join(", ")
          : previo.grupoValidacion || reg.grupoValidacion;

      mapa.set(clave, {
        ...previo,
        ...reg,
        id: previo.id || reg.id,
        cedula: previo.cedula !== "N/A" ? previo.cedula : reg.cedula,
        status:
          previo.status === "PartialMatch" || reg.status === "PartialMatch"
            ? "PartialMatch"
            : reg.status,
        categorias: categoriasUnidas,
        grupoValidacion: grupoFinal,
        diferencias: diferenciasUnidas,
        esMultiInconsistencia:
          diferenciasUnidas.length > 1 || categoriasUnidas.length > 1,
        linea: lineaFinal,
        rawCSV: rawCSVFinal,
        detalles: { ...(reg.detalles || {}), ...(previo.detalles || {}) },
        motivo: previo.motivo || reg.motivo,
      });
    };

    existentes.forEach(incorporar);
    nuevos.forEach(incorporar);
    return Array.from(mapa.values());
  }

  public async loadPendingData() {
    const compId = this.getCompontente();

    const payload = {
      funcion: environment.funcion.LISTAR_REVISION_FIDEICOMITENTES,
      parametros: compId.toString(),
    };

    const acumulado: Discrepancia[] = [];

    try {
      await this.apiService.postStream("crudstream", payload, (item: any) => {
        // item tiene el formato {parametro: 3, listado: [ {linea:"",casos:"rechazos",cedula:"10309188",estatus:0,detalles:{...},motivo:{...}}... ]}
        if (!item || !item.listado || !Array.isArray(item.listado)) return;

        const parametro = item.parametro;

        item.listado.forEach((element: any) => {
          const { linea, casos, cedula, estatus, detalles, motivo } = element;

          const diferencias: IDiferenciaCampo[] = [];
          const carpetas = new Set<string>();
          const dts = detalles || {};

          // 1. Evaluar objeto 'motivo' si viene estructurado desde el backend
          if (motivo) {
            if (Array.isArray(motivo.categorias) && motivo.categorias.length > 0) {
              motivo.categorias.forEach((cat: string) => {
                const normal = this.normalizarCategoria(cat);
                if (normal) carpetas.add(normal);
              });
            }

            if (Array.isArray(motivo.campos) && motivo.campos.length > 0) {
              motivo.campos.forEach((c: any) => {
                const carp = this.getCarpetaPorCampo(c.campo);
                if (carp !== "OTROS") {
                  carpetas.add(carp);
                }
                diferencias.push({
                  campo: c.campo,
                  etiqueta: this.formatEtiqueta(c.campo),
                  origenCSV: c.valor_csv !== undefined && c.valor_csv !== null ? String(c.valor_csv) : "",
                  sistemaGRPC: c.valor_sssifanb !== undefined && c.valor_sssifanb !== null ? String(c.valor_sssifanb) : "",
                  carpeta: carp,
                  decision: "PENDIENTE",
                });
              });
            }
          }

          // 2. Si no se especificaron discrepancias por motivo, recurrir a comparación con delimitador detectado
          if (carpetas.size === 0) {
            const delimiter = (linea || "").includes(";") ? ";" : ",";
            const csvValues = (linea || "").split(delimiter);
            const csvObj: any = {
              cedula: (csvValues[0] || "").trim(),
              grado: (csvValues[1] || "").trim(),
              n_hijos: (csvValues[2] || "").trim(),
              fecha_ingreso: (csvValues[3] || "").trim(),
              f_ult_ascenso: (csvValues[4] || "").trim(),
              st_profesion: (csvValues[5] || "").trim(),
              anio_reconocido: (csvValues[6] || "").trim(),
              mes_reconocido: (csvValues[7] || "").trim(),
              dia_reconocido: (csvValues[8] || "").trim(),
            };

            Object.keys(dts).forEach((key) => {
              if (csvObj[key] === undefined) return;
              const valCSV = csvObj[key];
              const valSistema = dts[key];

              const normalize = (v: any) =>
                v !== null && v !== undefined
                  ? v.toString().trim().split("T")[0]
                  : "";

              if (valCSV !== "" && valSistema !== "" && normalize(valCSV) !== normalize(valSistema)) {
                const carpeta = this.getCarpetaPorCampo(key);
                carpetas.add(carpeta);

                diferencias.push({
                  campo: key,
                  etiqueta: this.formatEtiqueta(key),
                  origenCSV: valCSV,
                  sistemaGRPC: valSistema,
                  carpeta: carpeta,
                  decision: "PENDIENTE",
                });
              }
            });
          }

          // 3. Evaluar estatus administrativos
          if (element.componente_id == null && element.grado_id == null && (carpetas.size === 0 || carpetas.has("OTROS"))) {
            carpetas.add("NUEVO");
          } else if (element.componente && element.componente_id && element.componente != element.componente_id) {
            carpetas.add("CAMBIO_COMPONENTE");
          }

          if (estatus == 202 || estatus == 203) {
            carpetas.add("REINCORPORADOS");
          } else if (estatus == 205) {
            carpetas.add("PARALIZADOS");
          } else if (estatus == 204 || estatus == 206) {
            carpetas.add("RETIRADOS");
          }

          const categoriasArr = Array.from(carpetas);
          const grupoValidacion =
            categoriasArr.length > 0
              ? categoriasArr.join(", ")
              : (casos === "rechazos" ? "RECHAZADO" : "SIN DISCREPANCIAS");

          const lineaBase =
            (linea || "").trim() ||
            this.construirLineaBaseCSV(element) ||
            this.construirLineaBaseCSV(dts);

          acumulado.push({
            id: cedula || new Date().getTime().toString() + Math.random(),
            cedula: cedula || "N/A",
            status: casos === "rechazos" || categoriasArr.length > 0 ? "PartialMatch" : "Match",
            grupoValidacion: grupoValidacion,
            categorias: categoriasArr,
            esMultiInconsistencia: diferencias.length > 1 || categoriasArr.length > 1,
            fechaOperacion: new Date().toISOString().split("T")[0],
            anioReconocido: Number(dts.anio_reconocido || 0),
            grado: dts.grado || "",
            diferencias: diferencias,
            linea: lineaBase,
            rawCSV: lineaBase,
            parametro: parametro,
            detalles: dts,
            casos: casos,
            estatus: estatus,
            motivo: motivo,
            estadoReporte: "SIN_REPORTE",
            totalCamposReportados: 0,
          });
        });
      });

      this.registrosSubject.next(
        this.fusionarRegistrosPorCedula(this.registrosSubject.value, acumulado),
      );
      this.sincronizarRechazosReportados();
      this.cdr.markForCheck();
    } catch (error) {
      console.error("Error al cargar datos en stream:", error);
    }
  }

  public getCompontente(abreviado?: string): number {
    const valor = (
      abreviado ||
      this.componenteSeleccionado ||
      sessionStorage.getItem("existe_componente") ||
      ""
    )
      .trim()
      .toUpperCase();

    if (valor.startsWith("EJ") || valor.includes("EJERC")) {
      return 1;
    }
    if (valor.startsWith("AR") || valor.includes("ARMADA")) {
      return 2;
    }
    if (valor.startsWith("AV") || valor.includes("AVIAC")) {
      return 3;
    }
    if (
      valor.startsWith("GN") ||
      valor.startsWith("GU") ||
      valor.includes("GUARDIA") ||
      valor.includes("GNB")
    ) {
      return 4;
    }
    return 0;
  }

  /**
   * Obtiene el nombre del componente en minúsculas requerido por la consulta (ejercito, aviacion, guardia, armada).
   */
  public getNombreComponenteParam(comp?: string): string {
    const valor = (
      comp ||
      this.componenteSeleccionado ||
      sessionStorage.getItem("existe_componente") ||
      ""
    )
      .trim()
      .toUpperCase();

    if (valor.startsWith("AV") || valor.includes("AVIAC")) {
      return "aviacion";
    }
    if (valor.startsWith("EJ") || valor.includes("EJERC")) {
      return "ejercito";
    }
    if (
      valor.startsWith("GN") ||
      valor.startsWith("GU") ||
      valor.includes("GUARDIA") ||
      valor.includes("GNB")
    ) {
      return "guardia";
    }
    if (valor.startsWith("AR") || valor.includes("ARMADA")) {
      return "armada";
    }
    return valor.toLowerCase();
  }

  /**
   * Normaliza la categoría indicada en motivo.categorias a los IDs de carpetas del sistema.
   */
  public normalizarCategoria(cat: string): string {
    if (!cat) return "OTROS";
    const c = cat.trim().toUpperCase();
    if (c.includes("GRADO")) return "GRADOS";
    if (c.includes("FECHA")) return "FECHAS";
    if (c.includes("RECONOC") || c.includes("TIEMPO")) return "TIEMPO_RECONOCIDO";
    if (c.includes("FAMILI") || c.includes("HIJO")) return "FAMILIA";
    if (c.includes("PROFESI")) return "PROFESION";
    if (c.includes("NUEVO")) return "NUEVO";
    if (c.includes("REINCORPORA")) return "REINCORPORADOS";
    if (c.includes("PARALIZA")) return "PARALIZADOS";
    if (c.includes("CAMBIO") || c.includes("COMPONENTE")) return "CAMBIO_COMPONENTE";
    if (c.includes("RETIRA")) return "RETIRADOS";
    return c;
  }

  /**
   * Deduce la carpeta de validación asociada a un campo con discrepancia.
   */
  public getCarpetaPorCampo(campo: string): string {
    const f = (campo || "").toLowerCase();
    if (f.includes("grado")) return "GRADOS";
    if (f.includes("fecha") || f === "f_ult_ascenso") return "FECHAS";
    if (f.includes("reconocido")) return "TIEMPO_RECONOCIDO";
    if (f.includes("profesion") || f === "st_profesion") return "PROFESION";
    if (f.includes("hijo") || f === "n_hijos" || f.includes("familia")) return "FAMILIA";
    if (f.includes("componente")) return "CAMBIO_COMPONENTE";
    return "OTROS";
  }

  /**
   * Formatea la etiqueta legible para un campo técnico.
   */
  public formatEtiqueta(campo: string): string {
    const etiquetas: Record<string, string> = {
      grado: "Grado",
      n_hijos: "Número de Hijos",
      fecha_ingreso: "Fecha de Ingreso",
      f_ult_ascenso: "Fecha Último Ascenso",
      st_profesion: "Prima de Profesión",
      anio_reconocido: "Años Reconocidos",
      mes_reconocido: "Meses Reconocidos",
      dia_reconocido: "Días Reconocidos",
      componente: "Componente Militar",
    };
    return (
      etiquetas[campo] ||
      campo.charAt(0).toUpperCase() + campo.slice(1).replace(/_/g, " ")
    );
  }

  public async LoadDataDiscrepacia() {
    const compNombre = this.getNombreComponenteParam();
    const payload = {
      funcion: environment.funcion.LISTAR_TMP_COMPONENTE,
      parametros: compNombre,
    };

    const acumulado: Discrepancia[] = [];

    try {
      await this.apiService.postStream(
        "crudstream",
        payload,
        (element: any) => {
          if (!element) return;

          // Descomenta este console.log temporalmente si necesitas ver qué trae cada fila
          // console.log("Fila recibida: ", element);

          const carpetas = new Set<string>();
          const diferencias: IDiferenciaCampo[] = [];

          // Condiciones especiales del usuario para clasificar en la carpeta
          // Si el militar no existe en la base de datos, componente_id y grado_id serán nulos
          if (element.componente_id == null && element.grado_id == null) {
            carpetas.add("NUEVO");
          } else if (element.componente != element.componente_id) {
            carpetas.add("CAMBIO_COMPONENTE");
          } else {
            if (element.status_id == 202 || element.status_id == 203) {
              carpetas.add("REINCORPORADOS");
            }
            if (element.status_id == 205) {
              carpetas.add("PARALIZADOS");
            }
            if (element.status_id == 204 || element.status_id == 206) {
              carpetas.add("RETIRADOS");
            }
          }

          const categoriasArr = Array.from(carpetas);
          const grupoValidacion =
            categoriasArr.length > 0
              ? categoriasArr.join(", ")
              : "SIN DISCREPANCIAS";

          const lineaBase = this.construirLineaBaseCSV(element);

          acumulado.push({
            id:
              element.cedula || new Date().getTime().toString() + Math.random(),
            cedula: element.cedula || "N/A",
            status: categoriasArr.length > 0 ? "PartialMatch" : "Match",
            grupoValidacion: grupoValidacion,
            categorias: categoriasArr,
            esMultiInconsistencia: categoriasArr.length > 1,
            fechaOperacion: new Date().toISOString().split("T")[0],
            anioReconocido: Number(element.anio_reconocido || 0),
            grado: element.grado || "",
            diferencias: diferencias,
            linea: lineaBase,
            rawCSV: lineaBase,
            parametro: "3",
            detalles: element,
            casos: "",
            estatus: element.status_id,
            estadoReporte: "SIN_REPORTE",
            totalCamposReportados: 0,
          });
        },
      );

      this.registrosSubject.next(
        this.fusionarRegistrosPorCedula(this.registrosSubject.value, acumulado),
      );
      this.sincronizarRechazosReportados();
      this.cdr.markForCheck();
    } catch (error) {
      console.error("Error al cargar datos en stream:", error);
    }
  }

  private calculateKPIs(data: Discrepancia[]): void {
    const tieneCat = (d: Discrepancia, cat: string) =>
      (d.categorias && d.categorias.includes(cat)) ||
      d.grupoValidacion.includes(cat);

    this.kpis = {
      total: data.length,
      conDiscrepancias: data.filter(
        (d) => d.diferencias.length > 0 || d.status === "PartialMatch",
      ).length,
      multiples: data.filter((d) => d.esMultiInconsistencia).length,
      fechas: data.filter((d) => tieneCat(d, "FECHAS")).length,
      reconocimiento: data.filter((d) => tieneCat(d, "TIEMPO_RECONOCIDO"))
        .length,
      grados: data.filter((d) => tieneCat(d, "GRADOS")).length,
      familia: data.filter((d) => tieneCat(d, "FAMILIA")).length,
      profesion: data.filter((d) => tieneCat(d, "PROFESION")).length,
      nuevo: data.filter((d) => tieneCat(d, "NUEVO")).length,
      reincorporados: data.filter((d) => tieneCat(d, "REINCORPORADOS")).length,
      paralizados: data.filter((d) => tieneCat(d, "PARALIZADOS")).length,
      cambioComponente: data.filter((d) => tieneCat(d, "CAMBIO_COMPONENTE"))
        .length,
      retirados: data.filter((d) => tieneCat(d, "RETIRADOS")).length,
    };

    // Update Folder Counts
    this.navigationFolders.forEach((f) => {
      if (f.id === "TODOS") f.count = this.kpis.total;
      else if (f.id === "MULTIPLES") f.count = this.kpis.multiples;
      else if (f.id === "FECHAS") f.count = this.kpis.fechas;
      else if (f.id === "GRADOS") f.count = this.kpis.grados;
      else if (f.id === "TIEMPO_RECONOCIDO") f.count = this.kpis.reconocimiento;
      else if (f.id === "FAMILIA") f.count = this.kpis.familia;
      else if (f.id === "PROFESION") f.count = this.kpis.profesion;
      else if (f.id === "NUEVO") f.count = this.kpis.nuevo;
      else if (f.id === "REINCORPORADOS") f.count = this.kpis.reincorporados;
      else if (f.id === "PARALIZADOS") f.count = this.kpis.paralizados;
      else if (f.id === "CAMBIO_COMPONENTE")
        f.count = this.kpis.cambioComponente;
      else if (f.id === "RETIRADOS") f.count = this.kpis.retirados;
    });
  }

  // Búsqueda y Filtros
  public onSearch(event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    this.searchSubject.next(val);
  }

  public setFilter(grupo: string): void {
    this.filterGroupSubject.next(grupo);
    if (this.viewport) {
      this.viewport.scrollToIndex(0, "smooth");
    }
  }

  // Folder Navigation Methods
  public openFolder(folderId: string): void {
    this.currentFolder = folderId;
    this.setFilter(folderId);
    this.activeRecordId = null;
    this.activeRecord = null;
  }

  public closeFolder(): void {
    this.currentFolder = null;
    this.setFilter("TODOS");
    this.activeRecordId = null;
    this.activeRecord = null;
  }

  public getFolderDetails(folderId: string) {
    return (
      this.navigationFolders.find((f) => f.id === folderId) ||
      this.navigationFolders[this.navigationFolders.length - 1]
    );
  }

  @HostListener("document:keydown.escape", ["$event"])
  handleEscapeKey(event: KeyboardEvent) {
    if (this.modalService.hasOpenModals()) {
      return;
    }
    if (this.currentFolder) {
      this.closeFolder();
      this.cdr.markForCheck();
    }
  }

  public mostrarEstadisticas(): void {
    const total = this.kpis.total;
    const calcWidth = (val: number) => (total > 0 ? (val / total) * 100 : 0);
    const calcPct = (val: number) =>
      total > 0 ? `${Math.round((val / total) * 100)}%` : "0%";

    const discrepanciasCount = this.kpis.conDiscrepancias;
    const multiplesCount = this.kpis.multiples;
    const sinDiscrepancias = Math.max(0, total - discrepanciasCount);

    const categoriasConfig = [
      {
        id: "MULTIPLES",
        label: "Múltiples Inconsistencias (2+)",
        val: multiplesCount,
        color: "#0ea5e9",
        icon: "fa-layer-group",
      },
      {
        id: "GRADOS",
        label: "Grados Militares",
        val: this.kpis.grados,
        color: "#eab308",
        icon: "fa-medal",
      },
      {
        id: "FECHAS",
        label: "Fechas (Ingreso / Ascenso)",
        val: this.kpis.fechas,
        color: "#6366f1",
        icon: "fa-calendar-times",
      },
      {
        id: "TIEMPO_RECONOCIDO",
        label: "Tiempo Reconocido",
        val: this.kpis.reconocimiento,
        color: "#10b981",
        icon: "fa-history",
      },
      {
        id: "FAMILIA",
        label: "Carga Familiar (Hijos)",
        val: this.kpis.familia,
        color: "#ec4899",
        icon: "fa-users",
      },
      {
        id: "PROFESION",
        label: "Prima de Profesión",
        val: this.kpis.profesion,
        color: "#f97316",
        icon: "fa-user-md",
      },
      {
        id: "NUEVO",
        label: "Nuevos en Sistema",
        val: this.kpis.nuevo,
        color: "#3b82f6",
        icon: "fa-user-plus",
      },
      {
        id: "REINCORPORADOS",
        label: "Reincorporados",
        val: this.kpis.reincorporados,
        color: "#14b8a6",
        icon: "fa-user-check",
      },
      {
        id: "PARALIZADOS",
        label: "Paralizados",
        val: this.kpis.paralizados,
        color: "#f43f5e",
        icon: "fa-user-slash",
      },
      {
        id: "CAMBIO_COMPONENTE",
        label: "Cambio de Componente",
        val: this.kpis.cambioComponente,
        color: "#8b5cf6",
        icon: "fa-exchange-alt",
      },
      {
        id: "RETIRADOS",
        label: "Retirados",
        val: this.kpis.retirados,
        color: "#94a3b8",
        icon: "fa-user-minus",
      },
    ];

    const filasHtml = categoriasConfig
      .map(
        (c) => `
        <div style="display: flex; flex-direction: column; align-items: flex-start; margin-bottom: 10px;">
          <div style="display: flex; justify-content: space-between; width: 100%; margin-bottom: 4px;">
            <span style="font-weight: 600; color: #334155; font-size: 0.85rem; display: flex; align-items: center;">
              <i class="fas ${c.icon} mr-2" style="color: ${c.color}; font-size: 0.85rem; width: 16px;"></i> ${c.label}
            </span>
            <span style="font-weight: 700; color: ${c.color}; font-size: 0.85rem;">
              ${c.val} <small style="font-weight: 500; opacity: 0.75; font-size: 0.75rem;">(${calcPct(c.val)})</small>
            </span>
          </div>
          <div style="width: 100%; background: #e2e8f0; border-radius: 6px; height: 8px; overflow: hidden;">
            <div style="width: ${calcWidth(c.val)}%; background: ${c.color}; height: 100%; border-radius: 6px; transition: width 0.8s ease-in-out;"></div>
          </div>
        </div>
      `,
      )
      .join("");

    Swal.fire({
      title: "Resumen Estadístico de Auditoría",
      html: `
        <div style="display: flex; flex-direction: column; gap: 16px; margin-top: 10px; text-align: left;">
          
          <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px;">
            <div style="background: rgba(59, 130, 246, 0.08); border: 1px solid rgba(59, 130, 246, 0.2); padding: 10px 12px; border-radius: 12px; text-align: center;">
              <span style="font-size: 0.68rem; text-transform: uppercase; font-weight: 700; color: #64748b; letter-spacing: 0.4px;">Total Evaluado</span>
              <div style="font-size: 1.4rem; font-weight: 800; color: #1e293b; line-height: 1.2;">${total}</div>
            </div>
            <div style="background: rgba(234, 179, 8, 0.08); border: 1px solid rgba(234, 179, 8, 0.2); padding: 10px 12px; border-radius: 12px; text-align: center;">
              <span style="font-size: 0.68rem; text-transform: uppercase; font-weight: 700; color: #b45309; letter-spacing: 0.4px;">Discrepancias</span>
              <div style="font-size: 1.4rem; font-weight: 800; color: #b45309; line-height: 1.2;">${discrepanciasCount}</div>
            </div>
            <div style="background: rgba(16, 185, 129, 0.08); border: 1px solid rgba(16, 185, 129, 0.2); padding: 10px 12px; border-radius: 12px; text-align: center;">
              <span style="font-size: 0.68rem; text-transform: uppercase; font-weight: 700; color: #047857; letter-spacing: 0.4px;">Conformes</span>
              <div style="font-size: 1.4rem; font-weight: 800; color: #047857; line-height: 1.2;">${sinDiscrepancias}</div>
            </div>
          </div>

          <div style="max-height: 320px; overflow-y: auto; padding-right: 4px;">
            ${filasHtml}
          </div>

        </div>
      `,
      showConfirmButton: true,
      confirmButtonText: "Entendido",
      buttonsStyling: false,
      customClass: {
        confirmButton: "btn btn-outline-secondary px-4 py-2 mt-3",
        popup: "rounded-20 px-4 py-4",
        title: "font-weight-bold text-left w-100 m-0",
      },
    });
  }

  // Acciones Atómicas
  public selectRecord(id: string): void {
    if (this.activeRecordId !== id) {
      this.activeRecordId = id; // Resetea contexto visual para evitar colisiones
      this.activeRecord =
        this.registrosSubject.value.find((r) => r.id === id) || null;
      this.activeCategoryFilter = "TODAS";
    }
  }

  public setActiveCategoryFilter(categoria: string): void {
    this.activeCategoryFilter = categoria;
    this.cdr.markForCheck();
  }

  public getCategoriasExpediente(
    registro: Discrepancia | null,
  ): Array<{ id: string; label: string; count: number; color: string }> {
    if (!registro || !registro.diferencias.length) return [];

    const conteo = new Map<string, number>();
    registro.diferencias.forEach((d) => {
      const carp = d.carpeta || "OTROS";
      conteo.set(carp, (conteo.get(carp) || 0) + 1);
    });

    const lista = Array.from(conteo.entries()).map(([id, count]) => {
      const folder = this.navigationFolders.find((f) => f.id === id);
      return {
        id,
        label: folder ? folder.name : id,
        count,
        color: folder ? folder.color : "#64748b",
      };
    });

    if (this.currentFolder && this.currentFolder !== "TODOS" && this.currentFolder !== "MULTIPLES") {
      lista.sort((a, b) => {
        if (a.id === this.currentFolder) return -1;
        if (b.id === this.currentFolder) return 1;
        return 0;
      });
    }

    return lista;
  }

  public getDiferenciasFiltradas(
    registro: Discrepancia | null,
  ): IDiferenciaCampo[] {
    if (!registro) return [];

    let diffs = [...registro.diferencias];
    if (this.activeCategoryFilter !== "TODAS") {
      diffs = diffs.filter((d) => d.carpeta === this.activeCategoryFilter);
    } else if (
      this.currentFolder &&
      this.currentFolder !== "TODOS" &&
      this.currentFolder !== "MULTIPLES"
    ) {
      diffs.sort((a, b) => {
        const aMatch = a.carpeta === this.currentFolder ? 0 : 1;
        const bMatch = b.carpeta === this.currentFolder ? 0 : 1;
        return aMatch - bMatch;
      });
    }

    return diffs;
  }

  public getCategoriaPrincipalBadge(registro: Discrepancia): {
    principal: string;
    extras: number;
  } {
    const cats =
      registro.categorias && registro.categorias.length > 0
        ? registro.categorias
        : registro.grupoValidacion
          .split(",")
          .map((c) => c.trim())
          .filter(Boolean);

    if (!cats.length) {
      return { principal: registro.grupoValidacion || "N/A", extras: 0 };
    }

    const preferida =
      this.currentFolder &&
        this.currentFolder !== "TODOS" &&
        this.currentFolder !== "MULTIPLES" &&
        cats.includes(this.currentFolder)
        ? this.currentFolder
        : cats[0];

    return {
      principal: preferida,
      extras: Math.max(0, cats.length - 1),
    };
  }

  public toggleDecisionCampo(
    registro: Discrepancia,
    diff: IDiferenciaCampo,
    decision: "ACEPTAR" | "RECHAZAR",
  ): void {
    if (decision === "RECHAZAR" && diff.reportado) return;
    if (decision === "ACEPTAR" && diff.aceptado) return;

    const nuevaDecision: DecisionCampo =
      diff.decision === decision ? "PENDIENTE" : decision;

    const actualizados = this.registrosSubject.value.map((r) => {
      if (r.id !== registro.id) return r;
      return {
        ...r,
        diferencias: r.diferencias.map((d) =>
          d.campo === diff.campo ? { ...d, decision: nuevaDecision } : d,
        ),
      };
    });

    this.registrosSubject.next(actualizados);
    this.activeRecord =
      actualizados.find((r) => r.id === registro.id) || null;
    this.cdr.markForCheck();
  }

  public limpiarDecisionesExpediente(registro: Discrepancia): void {
    const actualizados = this.registrosSubject.value.map((r) => {
      if (r.id !== registro.id) return r;
      return {
        ...r,
        diferencias: r.diferencias.map((d) => ({
          ...d,
          decision: "PENDIENTE" as DecisionCampo,
        })),
      };
    });

    this.registrosSubject.next(actualizados);
    this.activeRecord =
      actualizados.find((r) => r.id === registro.id) || null;
    this.cdr.markForCheck();
  }

  public getResumenDecisiones(registro: Discrepancia | null): {
    aceptar: number;
    rechazar: number;
    pendientes: number;
    reportados: number;
    aceptados: number;
    total: number;
  } {
    if (!registro) {
      return {
        aceptar: 0,
        rechazar: 0,
        pendientes: 0,
        reportados: 0,
        aceptados: 0,
        total: 0,
      };
    }

    const diffs = registro.diferencias || [];
    const aceptar = diffs.filter((d) => d.decision === "ACEPTAR").length;
    const rechazar = diffs.filter((d) => d.decision === "RECHAZAR").length;
    const reportados = diffs.filter((d) => d.reportado).length;
    const aceptados = diffs.filter((d) => d.aceptado).length;
    const pendientes = diffs.filter(
      (d) => d.decision === "PENDIENTE" && !d.reportado && !d.aceptado,
    ).length;

    return {
      aceptar,
      rechazar,
      pendientes,
      reportados,
      aceptados,
      total: diffs.length,
    };
  }

  private validarCoherenciaFechas(
    registro: Discrepancia,
    camposAceptar: IDiferenciaCampo[],
  ): void {
    const aceptarSet = new Set(camposAceptar.map((c) => c.campo));
    const diffIngreso = registro.diferencias.find(
      (d) => d.campo === "fecha_ingreso",
    );
    const diffAscenso = registro.diferencias.find(
      (d) => d.campo === "f_ult_ascenso",
    );
    if (!diffIngreso && !diffAscenso) return;

    const fIngresoStr = diffIngreso
      ? aceptarSet.has("fecha_ingreso")
        ? diffIngreso.origenCSV
        : diffIngreso.sistemaGRPC
      : String(registro.detalles?.fecha_ingreso || "");

    const fAscensoStr = diffAscenso
      ? aceptarSet.has("f_ult_ascenso")
        ? diffAscenso.origenCSV
        : diffAscenso.sistemaGRPC
      : String(registro.detalles?.f_ult_ascenso || "");

    const dIngreso = new Date(fIngresoStr.split("T")[0]);
    const dAscenso = new Date(fAscensoStr.split("T")[0]);

    if (
      !isNaN(dIngreso.getTime()) &&
      !isNaN(dAscenso.getTime()) &&
      dIngreso.getTime() > dAscenso.getTime()
    ) {
      this.utilService.AlertMini(
        "top-end",
        "warning",
        "Aviso: la fecha de ingreso resultante es posterior a la fecha de último ascenso",
        4000,
      );
    }
  }

  public async procesarAccion(
    registro: Discrepancia,
    accion: "ACEPTAR" | "RECHAZAR",
  ): Promise<void> {
    this.selectRecord(registro.id);

    if (accion === "RECHAZAR") {
      const camposMarcadosRechazo = (registro.diferencias || []).filter(
        (d) => d.decision === "RECHAZAR" && !d.reportado,
      );
      this.abrirModalRechazo(registro, camposMarcadosRechazo);
      return;
    }

    const camposMarcadosAceptar = (registro.diferencias || []).filter(
      (d) => d.decision === "ACEPTAR" && !d.aceptado,
    );
    this.abrirModalActualizar(registro, camposMarcadosAceptar);
  }

  public abrirModalActualizar(
    registro: Discrepancia,
    camposMarcados: IDiferenciaCampo[] = [],
  ): void {
    const lineaBase = this.getLineaBaseRegistro(registro);
    const esParcial =
      camposMarcados.length > 0 &&
      camposMarcados.length < registro.diferencias.length;

    const camposAAplicar =
      camposMarcados.length > 0
        ? camposMarcados
        : registro.diferencias.filter((d) => !d.reportado && !d.aceptado);

    this.validarCoherenciaFechas(registro, camposAAplicar);

    this.registroActualizar = registro;
    this.camposActualizarSeleccionados = [...camposAAplicar];
    this.esActualizacionParcial = esParcial;
    this.cedulaActualizarExtraida = this.extraerCedulaDeLineaBase(
      lineaBase,
      registro.cedula,
    );
    this.cdr.markForCheck();

    this.modalService.open(this.modalActualizarCambios, {
      centered: true,
      size: "md",
      windowClass: "pastel-modal",
      backdrop: "static",
    });
  }

  public confirmarActualizacionCambios(): void {
    const registro = this.registroActualizar;
    if (!registro) return;

    const camposAplicados = [...this.camposActualizarSeleccionados];
    const esParcial = this.esActualizacionParcial;

    this.modalService.dismissAll();

    if (esParcial && camposAplicados.length > 0) {
      const camposSet = new Set(camposAplicados.map((c) => c.campo));
      const actualizados = this.registrosSubject.value.map((r) => {
        if (r.id !== registro.id) return r;
        return {
          ...r,
          diferencias: r.diferencias.map((d) =>
            camposSet.has(d.campo)
              ? { ...d, aceptado: true, decision: "PENDIENTE" as DecisionCampo }
              : d,
          ),
        };
      });

      const registroActualizado =
        actualizados.find((r) => r.id === registro.id) || null;
      const quedanPendientes = registroActualizado
        ? registroActualizado.diferencias.some(
          (d) => !d.aceptado && !d.reportado,
        )
        : false;

      if (!quedanPendientes) {
        const restantes = actualizados.filter((r) => r.id !== registro.id);
        this.registrosSubject.next(restantes);
        this.activeRecordId = null;
        this.activeRecord = null;
      } else {
        this.registrosSubject.next(actualizados);
        this.activeRecord = registroActualizado;
      }

      this.registroActualizar = null;
      this.camposActualizarSeleccionados = [];
      this.esActualizacionParcial = false;
      this.cdr.markForCheck();

      this.utilService.AlertMini(
        "top-end",
        "success",
        `${camposAplicados.length} campo(s) actualizado(s) para V-${registro.cedula}`,
        2500,
      );
    } else {
      // Remover elemento de la memoria cliente (Optimización visual)
      const current = this.registrosSubject.value.filter(
        (r) => r.id !== registro.id,
      );
      this.registrosSubject.next(current);
      this.activeRecordId = null;
      this.activeRecord = null;
      this.registroActualizar = null;
      this.camposActualizarSeleccionados = [];
      this.esActualizacionParcial = false;
      this.cdr.markForCheck();

      this.utilService.AlertMini(
        "top-end",
        "success",
        `Expediente V-${registro.cedula} actualizado y sincronizado con éxito`,
        2500,
      );
    }
  }

  public abrirModalRechazo(
    registro: Discrepancia,
    camposSeleccionados: IDiferenciaCampo[] = [],
  ): void {
    const lineaBase = this.getLineaBaseRegistro(registro);
    this.registroRechazo = registro;
    this.camposRechazoSeleccionados = [...camposSeleccionados];
    this.cedulaRechazoExtraida = this.extraerCedulaDeLineaBase(
      lineaBase,
      registro.cedula,
    );
    this.motivoRechazo = "";
    this.totalPalabrasMotivo = 0;
    this.motivoTocado = false;
    this.enviandoRechazo = false;
    this.cdr.markForCheck();

    this.modalService.open(this.modalRechazarCambios, {
      centered: true,
      size: "md",
      windowClass: "pastel-modal",
      backdrop: "static",
    });
  }

  public onMotivoRechazoInput(event: Event): void {
    const textarea = event.target as HTMLTextAreaElement;
    const valorNormalizado = (textarea.value || "")
      .toUpperCase()
      .slice(0, this.maxCaracteresMotivo);

    if (textarea.value !== valorNormalizado) {
      const pos = Math.min(
        textarea.selectionStart ?? valorNormalizado.length,
        valorNormalizado.length,
      );
      textarea.value = valorNormalizado;
      textarea.setSelectionRange(pos, pos);
    }

    this.motivoRechazo = valorNormalizado;
    this.totalPalabrasMotivo = this.contarPalabras(valorNormalizado);
    this.motivoTocado = true;
    this.cdr.markForCheck();
  }

  public confirmarRechazoCambios(): void {
    this.motivoTocado = true;
    const motivoLimpio = this.motivoRechazo.trim().toUpperCase();

    if (!this.registroRechazo || !motivoLimpio || this.enviandoRechazo) {
      this.cdr.markForCheck();
      return;
    }

    this.registrarRechazoColeccion(
      this.registroRechazo,
      motivoLimpio,
      this.camposRechazoSeleccionados,
    );
  }

  private registrarRechazoColeccion(
    registro: Discrepancia,
    motivo: string,
    camposSeleccionados: IDiferenciaCampo[] = [],
  ): void {
    const endpoint = "ccoleccion";
    const lineaBase = this.getLineaBaseRegistro(registro);
    const cedulaExtraida = this.extraerCedulaDeLineaBase(
      lineaBase,
      registro.cedula,
    );
    const codigoComponente = this.getCodigoComponenteNormalizado();
    const usuario = this.obtenerUsuarioActual();
    const fecha = new Date().toISOString();
    const idRegistro = `REC-${codigoComponente}-${cedulaExtraida}-${new Date().getTime()}`;

    const esRechazoParcial =
      camposSeleccionados.length > 0 &&
      registro.diferencias.length > 1 &&
      camposSeleccionados.length < registro.diferencias.length;

    const camposRechazadosPayload: ICampoRechazado[] | undefined =
      camposSeleccionados.length > 0
        ? camposSeleccionados.map((c) => ({
          campo: c.campo,
          etiqueta: c.etiqueta,
          valor_csv: c.origenCSV,
          valor_sssifanb: c.sistemaGRPC,
          carpeta: c.carpeta,
        }))
        : undefined;

    const objetoExtendido: IRechazoDiscrepancia = {
      id: idRegistro,
      usuario: usuario,
      fecha: fecha,
      linea_base: lineaBase,
      cedula: cedulaExtraida,
      status: "RECHAZADO",
      componente: codigoComponente,
      motivo: motivo,
      tipo_rechazo: esRechazoParcial ? "PARCIAL" : "TOTAL",
      estado_envio: "BORRADOR",
      lote_auditoria_id: "",
      leido_componente: false,
      ...(camposRechazadosPayload
        ? { campos_rechazados: camposRechazadosPayload }
        : {}),
    };

    const body = {
      coleccion: "err-fideicomitentes",
      objeto: objetoExtendido,
      donde: `{\"id\":\"${idRegistro}\"}`,
      driver: "MGDBA",
      upsert: true,
    };

    this.enviandoRechazo = true;
    this.cdr.markForCheck();

    this.apiService.post(endpoint, body).subscribe({
      next: () => {
        this.enviandoRechazo = false;
        this.rechazosReportados = [
          ...this.rechazosReportados,
          objetoExtendido,
        ];
        this.sincronizarRechazosReportados();
        this.registroRechazo = null;
        this.camposRechazoSeleccionados = [];
        this.motivoRechazo = "";
        this.totalPalabrasMotivo = 0;
        this.motivoTocado = false;
        this.modalService.dismissAll();
        this.cdr.markForCheck();

        const msgExito = esRechazoParcial
          ? `Rechazo parcial (${camposSeleccionados.length} campo(s)) registrado para V-${cedulaExtraida}`
          : `Rechazo registrado para la cédula V-${cedulaExtraida}`;

        this.utilService.AlertMini("top-end", "success", msgExito, 2500);
      },
      error: (err) => {
        console.error(
          "[Auditoría Discrepancias] Error al registrar rechazo en ccoleccion:",
          err,
        );
        this.enviandoRechazo = false;
        this.cdr.markForCheck();
        this.utilService.AlertMini(
          "top-end",
          "error",
          "Error al registrar el rechazo en la colección",
          3000,
        );
      },
    });
  }

  public getRechazosPendientesNotificar(): IRechazoDiscrepancia[] {
    return this.rechazosReportados.filter(
      (r) => r.estado_envio === "BORRADOR",
    );
  }

  public abrirModalFinalizarAnalisis(): void {
    const borradores = this.getRechazosPendientesNotificar();
    const registros = this.registrosSubject.value;
    const pendientes = registros.filter(
      (r) => !r.estadoReporte || r.estadoReporte === "SIN_REPORTE",
    ).length;

    const listaResumen =
      borradores.length > 0 ? borradores : this.rechazosReportados;

    this.resumenCierreAuditoria = {
      totalExpedientes: registros.length,
      totalRechazosBorrador: listaResumen.length,
      rechazosTotales: listaResumen.filter(
        (r) => !r.tipo_rechazo || r.tipo_rechazo === "TOTAL",
      ).length,
      rechazosParciales: listaResumen.filter(
        (r) => r.tipo_rechazo === "PARCIAL",
      ).length,
      pendientesSinDecision: pendientes,
    };

    this.observacionCierreLote = "";
    this.palabrasObservacionCierre = 0;
    this.enviandoCierreAuditoria = false;
    this.cdr.markForCheck();

    this.modalService.open(this.modalFinalizarAnalisis, {
      centered: true,
      size: "md",
      windowClass: "pastel-modal",
      backdrop: "static",
    });
  }

  public onObservacionCierreInput(event: Event): void {
    const textarea = event.target as HTMLTextAreaElement;
    const valorNormalizado = (textarea.value || "")
      .toUpperCase()
      .slice(0, this.maxCaracteresMotivo);

    if (textarea.value !== valorNormalizado) {
      const pos = Math.min(
        textarea.selectionStart ?? valorNormalizado.length,
        valorNormalizado.length,
      );
      textarea.value = valorNormalizado;
      textarea.setSelectionRange(pos, pos);
    }

    this.observacionCierreLote = valorNormalizado;
    this.palabrasObservacionCierre = this.contarPalabras(valorNormalizado);
    this.cdr.markForCheck();
  }

  public async confirmarFinalizarAnalisis(): Promise<void> {
    if (this.enviandoCierreAuditoria) return;

    const borradores = this.getRechazosPendientesNotificar();
    const listaAEnviar =
      borradores.length > 0 ? borradores : this.rechazosReportados;

    this.enviandoCierreAuditoria = true;
    this.cdr.markForCheck();

    const codigoComponente = this.getCodigoComponenteNormalizado();
    const usuario = this.obtenerUsuarioActual();
    const fechaCierre = new Date().toISOString();
    const fechaTag = fechaCierre.split("T")[0].replace(/-/g, "");
    const loteAuditoriaId = `AUD-${codigoComponente}-${fechaTag}-${new Date().getTime()}`;
    const observacion = this.observacionCierreLote.trim().toUpperCase();
    const nombreCsv = `rechazos_${codigoComponente}_${fechaTag}.csv`;
    const nombreZst = `${nombreCsv}.zst`;

    try {
      const sellados: IRechazoDiscrepancia[] = [];

      if (listaAEnviar.length > 0) {
        // 1. Consolidar CSV con campo motivo anexado desde err-fideicomitentes y subir respaldo ZSTD (.csv.zst)
        const csvContenido = this.construirCsvConsolidadoRechazos(
          listaAEnviar,
          loteAuditoriaId,
          codigoComponente,
        );
        const uploadBody = await this.subirRespaldoRechazosZstd(
          csvContenido,
          nombreZst,
        );

        // 2. Sellar cada documento del lote en err-fideicomitentes (estado_envio: "NOTIFICADO")
        for (const item of listaAEnviar) {
          const idDoc =
            item.id ||
            `REC-${codigoComponente}-${item.cedula}-${new Date().getTime()}`;
          const docActualizado: IRechazoDiscrepancia = {
            ...item,
            id: idDoc,
            status: "RECHAZADO",
            estado_envio: "NOTIFICADO",
            lote_auditoria_id: loteAuditoriaId,
            fecha_notificacion: fechaCierre,
            observacion_lote: observacion,
            leido_componente: false,
            archivo_respaldo: nombreZst,
          };

          await firstValueFrom(
            this.apiService.post("ccoleccion", {
              coleccion: "err-fideicomitentes",
              objeto: docActualizado,
              donde: `{\"id\":\"${idDoc}\"}`,
              driver: "MGDBA",
              upsert: true,
            }),
          );
          sellados.push(docActualizado);
        }

        // 3. Registrar archivo de rechazos en file-fideicomitentes con estatus RECHAZADO y detalle de rechazos_lote
        const rechazosLotePayload = sellados.map((s) => ({
          id: s.id,
          cedula: s.cedula,
          linea_base: s.linea_base,
          motivo: s.motivo,
          status: "RECHAZADO",
          componente: codigoComponente,
          usuario: s.usuario || usuario,
          fecha: s.fecha || fechaCierre,
          lote_auditoria_id: loteAuditoriaId,
        }));

        const notificacionLote = {
          ...(uploadBody || {}),
          id: loteAuditoriaId,
          tipo: "NOTIFICACION_RECHAZOS",
          componente: codigoComponente,
          estatus: "RECHAZADO",
          origen: nombreCsv,
          archivo_respaldo: nombreZst,
          procesados: sellados.length,
          errores: sellados.length,
          ok: 0,
          taza: 0,
          responsable: usuario,
          fecha: fechaCierre,
          lote_auditoria_id: loteAuditoriaId,
          observacion_lote: observacion,
          leido_componente: false,
          rechazos_lote: rechazosLotePayload,
        };

        await firstValueFrom(
          this.apiService.post("ccoleccion", {
            coleccion: "file-fideicomitentes",
            objeto: notificacionLote,
            donde: `{\"id\":\"${loteAuditoriaId}\"}`,
            driver: "MGDBA",
            upsert: true,
          }),
        );
      }

      // 4. Cambiar el estatus del CSV de la nómina del componente de "EN REVISIÓN" a "PROCESADO"
      await this.actualizarNominaComponenteAProcesado(codigoComponente);

      // 5. Actualizar estado en memoria y cerrar modal
      if (sellados.length > 0) {
        const mapaSellados = new Map(sellados.map((s) => [s.id, s]));
        this.rechazosReportados = this.rechazosReportados.map(
          (r) => mapaSellados.get(r.id) || r,
        );
        this.sincronizarRechazosReportados();
      }
      this.observacionCierreLote = "";
      this.palabrasObservacionCierre = 0;
      this.enviandoCierreAuditoria = false;
      this.modalService.dismissAll();
      this.cdr.markForCheck();

      this.utilService.AlertMini(
        "top-end",
        "success",
        `Auditoría finalizada: nómina marcada como PROCESADO y ${sellados.length} rechazo(s) enviados (${codigoComponente})`,
        4000,
      );
    } catch (err) {
      console.error(
        "[Auditoría Discrepancias] Error al finalizar análisis y notificar componente:",
        err,
      );
      this.enviandoCierreAuditoria = false;
      this.cdr.markForCheck();
      this.utilService.AlertMini(
        "top-end",
        "error",
        "Error al finalizar la auditoría y notificar al componente",
        3500,
      );
    }
  }

  private async actualizarNominaComponenteAProcesado(
    codigoComponente: string,
  ): Promise<void> {
    if (!codigoComponente || codigoComponente === "N/A") return;

    const payload = {
      funcion: environment.funcion.LISTAR_FIDEICOMITENTES_POR_COMPONENTE,
      parametros: `${codigoComponente}`,
    };

    try {
      const data: any = await firstValueFrom(
        this.apiService.post("crud", payload),
      );
      let rawData: any[] = [];
      if (Array.isArray(data)) {
        rawData = data;
      } else if (data && Array.isArray(data.Cuerpo)) {
        rawData = data.Cuerpo;
      } else if (data && typeof data === "object") {
        rawData = [data];
      }

      const nominasEnRevision = rawData.filter((item: any) => {
        if (!item || !item.id) return false;
        const tipo = String(item.tipo || "").toUpperCase();
        const id = String(item.id || "").toUpperCase();
        if (tipo === "NOTIFICACION_RECHAZOS" || id.startsWith("AUD-")) {
          return false;
        }
        const est = String(item.estatus || "")
          .trim()
          .toUpperCase();
        return est === "EN REVISIÓN" || est === "EN REVISION";
      });

      for (const nomina of nominasEnRevision) {
        const objetoActualizado = {
          ...nomina,
          estatus: "PROCESADO",
        };
        delete objetoActualizado._id;

        await firstValueFrom(
          this.apiService.post("ccoleccion", {
            coleccion: "file-fideicomitentes",
            objeto: objetoActualizado,
            donde: `{\"id\":\"${nomina.id}\"}`,
            driver: "MGDBA",
            upsert: true,
          }),
        );
      }
    } catch (err) {
      console.warn(
        "[Auditoría Discrepancias] No se pudo actualizar estatus de nómina a PROCESADO:",
        err,
      );
    }
  }

  private construirCsvConsolidadoRechazos(
    lista: IRechazoDiscrepancia[],
    _loteAuditoriaId: string,
    _codigoComponente: string,
  ): string {
    const separator = ";";
    const headers = [
      "cedula",
      "grado",
      "n_hijos",
      "fecha_ingreso",
      "f_ult_ascenso",
      "st_profesion",
      "anio_reconocido",
      "mes_reconocido",
      "dia_reconocido",
      "motivo",
    ];

    const escapar = (val: unknown): string => {
      const str = val === null || val === undefined ? "" : String(val);
      const limpio = str.replace(/"/g, '""');
      return /["\n\r;,]/.test(limpio) ? `"${limpio}"` : limpio;
    };

    const rows = lista.map((item) => {
      const lineaBase = (item.linea_base || "").trim();
      const delimiter = lineaBase.includes(";") ? ";" : ",";
      const cols = lineaBase ? lineaBase.split(delimiter) : [];

      return [
        item.cedula || (cols[0] || "").trim(),
        (cols[1] || "").trim(),
        (cols[2] || "").trim(),
        (cols[3] || "").trim(),
        (cols[4] || "").trim(),
        (cols[5] || "").trim(),
        (cols[6] || "").trim(),
        (cols[7] || "").trim(),
        (cols[8] || "").trim(),
        item.motivo || "",
      ]
        .map(escapar)
        .join(separator);
    });

    return headers.join(separator) + "\n" + rows.join("\n");
  }

  private async subirRespaldoRechazosZstd(
    csvContent: string,
    nombreZst: string,
  ): Promise<any> {
    try {
      const bytes = new TextEncoder().encode("\ufeff" + csvContent);
      const safeArray = await new Promise<Uint8Array>((resolve, reject) => {
        ZstdCodec.run((zstd: any) => {
          try {
            const simple = new zstd.Simple();
            const compressedWasm = simple.compress(bytes);
            // Copia defensiva fuera de memoria WASM para evitar DataCloneError
            resolve(new Uint8Array(compressedWasm));
          } catch (err) {
            reject(err);
          }
        });
      });

      const blob = new Blob([safeArray], { type: "application/zstd" });
      const file = new File([blob], nombreZst, { type: "application/zstd" });
      const formData = new FormData();
      formData.append("archivos", file);
      formData.append("identificador", "REC-Fideicomitentes");
      formData.append("return", "true");

      return await new Promise<any>((resolve) => {
        this.fileService.uploadWithProgress("subirarchivos", formData).subscribe({
          next: (event: any) => {
            if (event.state === "DONE") {
              resolve(event.body || null);
            }
          },
          error: (err) => {
            console.warn(
              "[Auditoría Discrepancias] Respaldo ZSTD no subido (continúa sellado en err-fideicomitentes):",
              err,
            );
            resolve(null);
          },
        });
      });
    } catch (err) {
      console.warn(
        "[Auditoría Discrepancias] Error preparando respaldo ZSTD:",
        err,
      );
      return null;
    }
  }

  public getLineaBaseRegistro(registro: Discrepancia | null): string {
    if (!registro) return "";
    return (
      (registro.rawCSV || registro.linea || "").trim() ||
      this.construirLineaBaseCSV(registro.detalles)
    );
  }

  private construirLineaBaseCSV(element: any): string {
    if (!element) return "";

    const lineaDirecta = String(
      element.linea || element.rawCSV || element.linea_base || "",
    ).trim();
    if (lineaDirecta) {
      return lineaDirecta;
    }

    const normalizarFecha = (valor: unknown): string => {
      if (valor === null || valor === undefined || valor === "") return "";
      const str = String(valor).trim();
      return str.includes("T") ? str.split("T")[0] : str;
    };

    const normalizarValor = (valor: unknown, fallback: string = ""): string => {
      if (valor === null || valor === undefined || valor === "") return fallback;
      return String(valor).trim();
    };

    const campos = [
      normalizarValor(element.cedula),
      normalizarValor(element.grado ?? element.grado_csv),
      normalizarValor(element.n_hijos ?? element.numero_hijos, "0"),
      normalizarFecha(element.fecha_ingreso ?? element.f_ingreso),
      normalizarFecha(element.f_ult_ascenso ?? element.fecha_ultimo_ascenso),
      normalizarValor(element.st_profesion ?? element.profesion, "0"),
      normalizarValor(element.anio_reconocido, "0"),
      normalizarValor(element.mes_reconocido, "0"),
      normalizarValor(element.dia_reconocido, "0"),
    ];

    return campos.some((c) => c !== "") ? campos.join(";") : "";
  }

  private extraerCedulaDeLineaBase(
    lineaBase: string,
    fallbackCedula: string = "",
  ): string {
    if (lineaBase) {
      const delimiter = lineaBase.includes(";") ? ";" : ",";
      const primeraColumna = (lineaBase.split(delimiter)[0] || "")
        .replace(/^["']|["']$/g, "")
        .trim();
      if (primeraColumna) {
        return primeraColumna;
      }
    }
    return (fallbackCedula || "").trim();
  }

  public getCodigoComponenteNormalizado(): string {
    const valor = (
      this.componenteSeleccionado ||
      sessionStorage.getItem("existe_componente") ||
      ""
    )
      .trim()
      .toUpperCase();

    if (valor.startsWith("EJ") || valor.includes("EJERC")) return "EJ";
    if (valor.startsWith("AR") || valor.includes("ARMADA")) return "AR";
    if (valor.startsWith("AV") || valor.includes("AVIAC")) return "AV";
    if (
      valor.startsWith("GN") ||
      valor.startsWith("GU") ||
      valor.includes("GUARDIA") ||
      valor.includes("GNB")
    ) {
      return "GN";
    }
    return valor || "N/A";
  }

  private obtenerUsuarioActual(): string {
    return (
      this.loginService.Usuario?.usuario ||
      this.loginService.Usuario?.login ||
      "SISTEMA"
    );
  }

  private contarPalabras(texto: string): number {
    const limpio = (texto || "").trim();
    if (!limpio) return 0;
    return limpio.split(/\s+/).length;
  }

  public scrollToIndex(direction: "NEXT" | "PREV"): void {
    if (!this.viewport) return;
    const offset = direction === "NEXT" ? 1 : -1;
    const current = this.viewport.measureScrollOffset("top");
    this.viewport.scrollToOffset(current + offset * 250, "smooth");
  }

  public trackById(index: number, item: Discrepancia): string {
    return item.id;
  }
}

import {
  Component,
  TemplateRef,
  ViewChild,
  OnInit,
  ChangeDetectorRef,
} from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule, ReactiveFormsModule } from "@angular/forms";
import { NgbModule, NgbModal } from "@ng-bootstrap/ng-bootstrap";
import {
  DynamicTableComponent,
  DynamicTableConfig,
} from "src/app/shared/components/dynamic-table/dynamic-table.component";
import { PastelDatepickerComponent } from "src/app/shared/components/pastel-datepicker/pastel-datepicker.component";
import { MailboxLayoutComponent } from "src/app/shared/components/mailbox-layout/mailbox-layout.component";

import { ApiService } from "src/app/core/services/api.service";
import { LayoutService } from "src/app/core/services/layout/layout.service";
import { BaseWorkflowClass } from "src/app/shared/classes/base-workflow.class";
import { UtilService } from "src/app/core/services/util/util.service";
import { FileService } from "src/app/core/services/file.service";
import { LoginService } from "src/app/core/services/login/login.service";
import { ZstdCodec } from "zstd-codec";
import {
  COMPONENTES_MILITARES,
  GRADOS_MILITARES,
} from "src/app/core/models/militar/militar.model";
import { environment } from "src/environments/environment";
import { firstValueFrom } from "rxjs";
import Swal from "sweetalert2";

/**
 * Normaliza y obtiene el código de 2 caracteres del componente militar.
 * GUARDIA -> GN
 * ARMADA -> AR
 * AVIACION -> AV
 * EJERCITO -> EJ
 * @param componente Cadena opcional con el nombre o código. Si no se pasa, lee de sessionStorage('existe_componente').
 */
export function obtenerCodigoComponente(componente?: string | null): string {
  const comp =
    componente !== undefined && componente !== null
      ? componente
      : sessionStorage.getItem("existe_componente") || "";

  if (!comp) return "";
  const normalizado = comp.trim().toUpperCase();

  if (
    normalizado.startsWith("GUARDIA") ||
    normalizado.includes("GNB") ||
    normalizado === "GN" ||
    normalizado === "GU"
  ) {
    return "GN";
  }
  if (normalizado.startsWith("ARMADA") || normalizado === "AR") {
    return "AR";
  }
  if (
    normalizado.startsWith("AVIAC") ||
    normalizado.startsWith("AVIACIÓN") ||
    normalizado === "AV"
  ) {
    return "AV";
  }
  if (
    normalizado.startsWith("EJERC") ||
    normalizado.startsWith("EJÉRC") ||
    normalizado === "EJ"
  ) {
    return "EJ";
  }

  return normalizado.substring(0, 2);
}

/**
 * Lista de códigos CPACE excluidos para homologación de grados.
 */
export const CODIGOS_GRADOS_EXCLUIDOS: string[] = [
  "3100",
  "3110",
  "3120",
  "3130",
  "3140",
  "3150",
  "3160",
  "3170",
  "4180",
  "4190",
  "4200",
  "4210",
  "4220",
  "4230",
  "4240",
  "4250",
  "4260",
  "5270",
  "5280",
  "5290",
  "5300",
  "5310",
  "5320",
  "7400",
  "7410",
  "7420",
  "7430",
  "7440",
  "7450",
  "8440",
  "8450",
  "8460",
  "8470",
  "8480",
  "8490",
  "8500",
  "8510",
];

@Component({
  selector: "app-cargar-nomina",
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    NgbModule,
    DynamicTableComponent,
    PastelDatepickerComponent,
    MailboxLayoutComponent,
  ],
  templateUrl: "./cargar-nomina.component.html",
  styleUrls: ["./cargar-nomina.component.scss"],
})
export class CargarNominaComponent extends BaseWorkflowClass implements OnInit {
  public componentes = COMPONENTES_MILITARES;
  public grados = GRADOS_MILITARES;

  @ViewChild("modalAprobar") modalAprobar!: TemplateRef<any>;
  @ViewChild("modalRechazar") modalRechazar!: TemplateRef<any>;
  @ViewChild("modalCSV") modalCSV!: TemplateRef<any>;
  @ViewChild("modalNuevo") modalNuevo!: TemplateRef<any>;
  @ViewChild("modalHomologacion") modalHomologacion!: TemplateRef<any>;

  // Variables de Homologación de Grados
  public homologaciones: any[] = [];
  public filteredHomologaciones: any[] = [];
  public filtroBusqueda: string = "";
  public filtroComponente: string = "";
  public filtroGrado: string = "";
  public editandoHomologacion: boolean = false;
  public homologacionForm: any = {
    id: "",
    descripcion: "",
    abreviatura: "",
    codIpsfanb: "",
    codComponente: "",
    cod_componente: "",
  };

  private defaultHomologaciones = [
    {
      id: "1",
      descripcion: "GENERAL EN JEFE",
      abreviatura: "G/J",
      codIpsfanb: "G/J",
      codComponente: "EJ",
    },
    {
      id: "2",
      descripcion: "ALMIRANTE EN JEFE",
      abreviatura: "A/J",
      codIpsfanb: "A/J",
      codComponente: "AR",
    },
    {
      id: "3",
      descripcion: "MAYOR GENERAL",
      abreviatura: "M/G",
      codIpsfanb: "M/G",
      codComponente: "AV",
    },
    {
      id: "4",
      descripcion: "ALMIRANTE",
      abreviatura: "ALM",
      codIpsfanb: "ALM",
      codComponente: "AR",
    },
    {
      id: "5",
      descripcion: "GENERAL DE DIVISIÓN",
      abreviatura: "G/D",
      codIpsfanb: "G/D",
      codComponente: "EJ",
    },
    {
      id: "6",
      descripcion: "VICEALMIRANTE",
      abreviatura: "V/A",
      codIpsfanb: "V/A",
      codComponente: "AR",
    },
    {
      id: "7",
      descripcion: "GENERAL DE BRIGADA",
      abreviatura: "G/B",
      codIpsfanb: "G/B",
      codComponente: "GN",
    },
    {
      id: "8",
      descripcion: "CONTRALMIRANTE",
      abreviatura: "C/A",
      codIpsfanb: "C/A",
      codComponente: "AR",
    },
    {
      id: "9",
      descripcion: "CORONEL",
      abreviatura: "CNEL",
      codIpsfanb: "CNEL",
      codComponente: "EJ",
    },
    {
      id: "10",
      descripcion: "CAPITÁN DE NAVÍO",
      abreviatura: "C/N",
      codIpsfanb: "C/N",
      codComponente: "AR",
    },
  ];

  public pasoActual: number = 1;
  public cargandoArchivos: boolean = false;
  public isManifestLoaded: boolean = false;
  public progresoCarga: number = 0;
  public progresoSubida: number = 0;
  public estadoSubida: string = "";
  public fileToUpload: File | null = null;
  public totalRegistros: number = 0;
  public erroresFechas: any[] = [];
  public totalErroresFechas: number = 0;
  public headerOriginal: string = "";
  public lineasCorrectas: string[] = [];
  public totalRegistrosCorrectos: number = 0;
  public columnasPrevia: string[] = [];
  public lineasCorrectasPrevia: string[][] = [];

  public selectedItem: any = null;
  private masterPendingData: any[] = [];
  public manifestFilesData: any[] = [];
  private manifestMetadata: any = null;
  private rechazosErrFideicomitentes: any[] = [];
  private rechazosErrNoBorrador: any[] = [];
  private notificacionesFileFideicomitentes: any[] = [];
  public rechazosErrRow: any = null;
  public rechazosNotificadosRows: any[] = [];
  public procesandoCsvSDC: boolean = false;
  public tieneNotificacionRechazosNoLeida: boolean = false;
  private alertaNotificacionMostrada: boolean = false;
  public ultimoLoteNotificado: {
    loteId: string;
    total: number;
    auditor: string;
    fecha: string;
    observacion: string;
    leido: boolean;
  } | null = null;

  @ViewChild("modalEstadisticas") modalEstadisticas!: TemplateRef<any>;

  // Fields for the wizard step 1
  public tipoNominaSeleccionado: string = "";
  public componenteSeleccionado: string = "";
  public fechaRegistro: string = "";
  public mostrarDetalles: boolean = true;

  public validacionHomologada = [];

  // Variables para las 4 tarjetas de indicadores
  public showCards: boolean = false;
  public cardCorrectoCount: number = 0;
  public cardRevisionCount: number = 0;
  public cardRechazoCount: number = 0;
  public cardNuevosCount: number = 0;

  // Variables para porcentajes (100% = Correctos + Revision + Nuevos)
  public pctCorrectos: number = 0;
  public pctRevision: number = 0;
  public pctNuevos: number = 0;

  // --- CONFIG: Tabla Principal (Cargar Nómina) ---
  public pendingTableConfig: DynamicTableConfig = {
    selectable: false,
    rowClickable: true,
    showPagination: true,
    pageSize: 10,
    hoverActions: true,
    tableClass: "mailbox-table w-100 mb-0",
    containerClass: "p-0 border-0 shadow-none",
    columns: [
      {
        key: "idFormat",
        header: "ID",
        type: "html",
        align: "left",
        cssClass: "px-4 py-3 align-middle text-nowrap",
      },
      {
        key: "componenteFormat",
        header: "Comp.",
        type: "html",
        align: "center",
        cssClass: "align-middle",
      },
      {
        key: "origenFormat",
        header: "Archivo",
        type: "html",
        align: "left",
        cssClass: "align-middle",
      },
      {
        key: "cantidadFormat",
        header: "Procesados",
        type: "html",
        align: "center",
        cssClass: "align-middle font-weight-700",
      },
      {
        key: "fechaFormat",
        header: "Fecha",
        type: "html",
        align: "center",
        cssClass: "text-muted align-middle",
      },
      {
        key: "estatusFormat",
        header: "Estatus",
        type: "html",
        align: "center",
        cssClass: "align-middle",
      },
    ],
    actions: [],
  };

  public pendingTableData: any[] = [];
  public Componente = "";

  constructor(
    protected override apiService: ApiService,
    protected override layoutService: LayoutService,
    private modalService: NgbModal,
    private utilService: UtilService,
    private fileService: FileService,
    private loginService: LoginService,
    private cdr: ChangeDetectorRef,
  ) {
    super(apiService, layoutService, "");
  }

  ngOnInit(): void {
    this.layoutService.triggerScrollToTop();
    this.loadMockTabs();
    this.loadPendingData();

    this.layoutService.toggleCards(false);
    this.layoutService.updateHeader({
      title: "Principal / Componente: Cargar Nómina",
      showBackButton: true,
      alertSeverity: 1,
      showAlertsIcon: true,
    });

    this.Componente = obtenerCodigoComponente();
    this.cargarRechazosErrFideicomitentes();
  }

  private tieneNominaEnRevision(): boolean {
    return this.masterPendingData.some((item: any) => {
      const estatus = String(item?.estatus || "")
        .trim()
        .toUpperCase();
      return estatus === "EN REVISIÓN" || estatus === "EN REVISION";
    });
  }

  private tieneNominaProcesada(): boolean {
    return this.masterPendingData.some((item: any) => {
      const estatus = String(item?.estatus || "")
        .trim()
        .toUpperCase();
      return (
        estatus === "PROCESADO" ||
        estatus === "APROBADO" ||
        estatus === "CONCILIADO"
      );
    });
  }

  private consultarDatosFideicomitentes(): void {
    // Mientras exista una nómina en "EN REVISIÓN" (el Fideicomitente aún no ha finalizado la auditoría),
    // mostrar el aviso de revisión pendiente y no desplegar tarjetas definitivas.
    if (this.tieneNominaEnRevision()) {
      this.showCards = false;
      this.isManifestLoaded = false;
      this.manifestFilesData = [];
      this.utilService.AlertMini(
        "top-end",
        "info",
        `Nomina esta en proceso de revision`,
        4000,
      );
      return;
    }

    if (!this.tieneNominaProcesada()) {
      this.showCards = false;
      this.isManifestLoaded = false;
      this.manifestFilesData = [];
      return;
    }

    const compCodigo = obtenerCodigoComponente();

    let xAPI = {
      funcion: "Fnx_DatosFideicomitentes",
      componente: `${compCodigo}`,
      // componente: `19`,
    };

    this.apiService.post("fnx", xAPI).subscribe({
      next: (data: any) => {
        console.log(data.contenido.id);
        setTimeout(() => {
          this.apiService.get("fnx:" + data.contenido.id).subscribe({
            next: (data: any) => {
              console.log("datos de la nomina: " + data.documento);
              if (data.documento == "PROCESADO") {
                let manifiesto = JSON.parse(data.rs);
                console.log(manifiesto);
                if (manifiesto && manifiesto.metrics) {
                  this.cardCorrectoCount = manifiesto.metrics.hits_100 || 0;
                  this.cardRevisionCount =
                    manifiesto.metrics.diferencias_parciales || 0;
                  this.cardRechazoCount =
                    manifiesto.metrics.no_encontrados_csv || 0;

                  if (manifiesto.metrics.no_encontrados_grpc !== undefined) {
                    this.cardNuevosCount =
                      manifiesto.metrics.no_encontrados_grpc;
                  } else if (manifiesto.metrics.registros_csv !== undefined) {
                    this.cardNuevosCount =
                      manifiesto.metrics.registros_csv -
                      ((manifiesto.metrics.hits_100 || 0) +
                        (manifiesto.metrics.diferencias_parciales || 0));
                  } else {
                    this.cardNuevosCount = 0;
                  }

                  if (
                    manifiesto.archivos_generados &&
                    Array.isArray(manifiesto.archivos_generados)
                  ) {
                    this.manifestMetadata = manifiesto;
                    this.isManifestLoaded = true;
                    const compBadge =
                      this.componenteSeleccionado || compCodigo || "N/A";
                    this.manifestFilesData = manifiesto.archivos_generados.map(
                      (item: any) => ({
                        ...item,
                        isManifestFile: true,
                        idFormat: `<div class="d-flex flex-column align-items-start"><span class="text-dark font-weight-600 mb-1" style="font-size: 0.9rem;">${item.nombre}</span></div>`,
                        componenteFormat: this.getComponentBadge(compBadge),
                        origenFormat: `<span class="text-dark font-weight-600" style="font-size: 0.9rem;"><i class="fas fa-file-excel text-success mr-1"></i>${item.nombre}</span>`,
                        cantidadFormat: `<span class="text-dark font-weight-600" style="font-size: 0.9rem;">${item.lineas > 0 ? item.lineas - 1 : 0}</span>`,
                        fechaFormat: this.utilService.formatFechaRelativa(
                          manifiesto.fecha || new Date().toISOString(),
                        ),
                        estatusFormat: `<span class="badge badge-pill badge-light text-muted border px-2 py-1" style="font-size: 0.75rem;">${item.descripcion || "Generado"}</span>`,
                      }),
                    );
                    this.sincronizarFilaRechazosErr();
                    this.filtrarDatosPorTab();
                  }

                  this.actualizarPorcentajes();
                  this.showCards = true;
                }
              } else {
                this.showCards = false;
              }
            },
            error: (err) => { },
          });
        }, 1000);
      },
      error: (err) => { },
    });
  }

  protected override onInitExtension(): void { }

  private loadMockTabs(): void {
    this.isLoadingData = true;
    setTimeout(() => {
      this.workflowTabs = [
        { id: "PRINCIPAL", nombre: "Activos / Procesados" },
        { id: "CORRECTOS", nombre: "Correctos" },
        { id: "REVISION", nombre: "Revisión" },
        { id: "NUEVOS", nombre: "Nuevos (Fideicomitentes)" },
      ];
      this.currentTabId = "PRINCIPAL";
      this.isLoadingData = false;
    }, 500);
  }

  public onMailboxSearch(term: string): void {
    if (!term) {
      this.filtrarDatosPorTab();
      return;
    }
    const st = term.toLowerCase();

    if (this.currentTabId === "REVISION") {
      this.pendingTableData = this.rechazosNotificadosRows.filter(
        (item) =>
          (item.id && item.id.toLowerCase().includes(st)) ||
          (item.loteAuditoriaId &&
            item.loteAuditoriaId.toLowerCase().includes(st)) ||
          (item.nombre && item.nombre.toLowerCase().includes(st)) ||
          (item.origen && item.origen.toLowerCase().includes(st)) ||
          (item.componente && item.componente.toLowerCase().includes(st)) ||
          (item.responsable && item.responsable.toLowerCase().includes(st)) ||
          (item.observacion && item.observacion.toLowerCase().includes(st)),
      );
      return;
    }

    const isPrincipalOrNoManifest =
      this.currentTabId === "PRINCIPAL" || !this.isManifestLoaded;
    const activeDataset = isPrincipalOrNoManifest
      ? this.masterPendingData
      : this.manifestFilesData;

    this.pendingTableData = activeDataset.filter((item) => {
      const isItemFromManifest =
        this.isManifestLoaded && this.currentTabId !== "PRINCIPAL";
      const matchesSearch = isItemFromManifest
        ? item.nombre && item.nombre.toLowerCase().includes(st)
        : (item.id && item.id.toLowerCase().includes(st)) ||
        (item.origen && item.origen.toLowerCase().includes(st)) ||
        (item.componente && item.componente.toLowerCase().includes(st));

      if (!matchesSearch) return false;

      switch (this.currentTabId) {
        case "PRINCIPAL":
          return !this.esNotificacionRechazoFideicomitente(item);
        case "CORRECTOS":
          if (this.isManifestLoaded) {
            return (
              item.nombre && item.nombre.toLowerCase().includes("correcto")
            );
          } else {
            return (
              item.estatus === "APROBADO" ||
              item.estatus === "PROCESADO" ||
              item.estatus === "PROCESO" ||
              item.estatus === "CONCILIADO"
            );
          }
        case "NUEVOS":
          if (this.isManifestLoaded) {
            return item.nombre && item.nombre.toLowerCase().includes("nuevo");
          } else {
            return (
              (item.origen && item.origen.toLowerCase().includes("nuevo")) ||
              item.estatus === "NUEVO" ||
              item.tipo === "NUEVO"
            );
          }
        default:
          return true;
      }
    });
  }

  private esNotificacionRechazoFideicomitente(item: any): boolean {
    if (!item) return false;
    const id = String(item.id || "").toUpperCase();
    const tipo = String(item.tipo || "").toUpperCase();
    const origen = String(item.origen || item.nombre || "").toLowerCase();
    return (
      tipo === "NOTIFICACION_RECHAZOS" ||
      Boolean(item.isErrFideicomitentes) ||
      id.startsWith("AUD-") ||
      id.startsWith("RECHAZOS-") ||
      origen.startsWith("rechazos_") ||
      origen === "rechazos.csv"
    );
  }

  public onMailboxTabSwitch(tabId: string): void {
    this.onTabSwitch(tabId, () => {
      this.filtrarDatosPorTab();
      if (tabId === "REVISION") {
        void this.cargarRechazosErrFideicomitentes();
      }
    });
  }

  public onMailboxRefresh(): void {
    this.loadPendingData();
    this.cargarRechazosErrFideicomitentes();
  }

  public onMailboxSelectAll(checked: boolean): void {
    this.allSelected = checked;
  }

  private actualizarPorcentajes(): void {
    // Para las tarjetas, evaluamos el porcentaje basándonos únicamente en el universo "Sano/En Proceso"
    // para que la suma de estas tres tendencias sea exactamente 100%.
    const baseTotal =
      this.cardCorrectoCount + this.cardRevisionCount + this.cardNuevosCount;

    if (baseTotal > 0) {
      this.pctCorrectos = Number(
        ((this.cardCorrectoCount / baseTotal) * 100).toFixed(1),
      );
      this.pctRevision = Number(
        ((this.cardRevisionCount / baseTotal) * 100).toFixed(1),
      );
      this.pctNuevos = Number(
        ((this.cardNuevosCount / baseTotal) * 100).toFixed(1),
      );
    } else {
      this.pctCorrectos = 0;
      this.pctRevision = 0;
      this.pctNuevos = 0;
    }
    this.cdr.detectChanges();
  }

  public mostrarEstadisticas(): void {
    if (this.modalEstadisticas) {
      this.modalService.open(this.modalEstadisticas, {
        centered: true,
        size: "lg",
        windowClass: "pastel-modal",
      });
    }
  }

  public loadPendingData(): void {
    this.isLoadingData = true;
    const compCodigo = obtenerCodigoComponente();

    const payload = {
      funcion: environment.funcion.LISTAR_FIDEICOMITENTES_POR_COMPONENTE,
      parametros: `${compCodigo}`,
    };

    this.apiService.post("crud", payload).subscribe({
      next: (data: any) => {
        this.isLoadingData = false;
        let rawData = [];
        if (Array.isArray(data)) {
          rawData = data;
        } else if (data && data.Cuerpo) {
          rawData = data.Cuerpo;
        } else if (data && typeof data === "object") {
          rawData = [data]; // En caso de que devuelva el objeto directo
        }

        // Separar nóminas enviadas por el componente vs notificaciones de cierre de auditoría
        const nominasComponente = rawData.filter(
          (item: any) => !this.esNotificacionRechazoFideicomitente(item),
        );
        this.notificacionesFileFideicomitentes = rawData.filter((item: any) =>
          this.esNotificacionRechazoFideicomitente(item),
        );

        // Si err-fideicomitentes no proyectó estado_envio pero ya existen lotes notificados en file-fideicomitentes, enlazar no-borradores
        if (
          !this.rechazosErrFideicomitentes.length &&
          this.notificacionesFileFideicomitentes.length > 0 &&
          this.rechazosErrNoBorrador.length > 0
        ) {
          this.rechazosErrFideicomitentes = [...this.rechazosErrNoBorrador];
        }

        const mappedData = nominasComponente.map((item) => ({
          ...item,
          idFormat: `
                        <div class="d-flex flex-column align-items-start">
                            <span class="text-dark font-weight-600 mb-1" style="font-size: 0.9rem;">${item.id || "N/A"}</span>
                            <small class="text-muted text-truncate" style="font-size: 0.75rem; max-width: 150px;" title="${item.responsable || "SISTEMA"}">
                                <i class="fas fa-user-shield mr-1 text-primary-teal"></i>${item.responsable || "SISTEMA"}
                            </small>
                        </div>
                    `,
          componenteFormat: this.getComponentBadge(item.componente || "N/A"),
          origenFormat: `<span class="text-dark font-weight-600" style="font-size: 0.9rem;"><i class="fas fa-file-excel text-muted mr-1"></i>${item.origen || ""}</span>`,
          cantidadFormat: `<span class="text-dark font-weight-600" style="font-size: 0.9rem;">${item.procesados || 0}</span>`,
          fechaFormat: this.utilService.formatFechaRelativa(item.fecha),
          estatusFormat: this.getStatusBadge(item.estatus || "PENDIENTE"),
        }));

        this.masterPendingData = [...mappedData];
        this.consultarDatosFideicomitentes();
        this.sincronizarFilaRechazosErr();
        this.filtrarDatosPorTab();
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.isLoadingData = false;
        console.error("Error al cargar datos:", err);
        this.masterPendingData = [];
        this.pendingTableData = [];
        this.cdr.detectChanges();
      },
    });
  }

  public filtrarDatosPorTab(): void {
    let filtered: any[] = [];
    if (this.currentTabId === "PRINCIPAL") {
      // Activos / Procesados: exclusivamente nóminas enviadas por el componente
      filtered = this.masterPendingData.filter(
        (item) => !this.esNotificacionRechazoFideicomitente(item),
      );
    } else if (this.currentTabId === "REVISION") {
      // Revisión: lotes de rechazos finalizados y notificados por Fideicomitentes (o archivo rechazos del manifiesto)
      if (this.rechazosNotificadosRows.length > 0) {
        filtered = [...this.rechazosNotificadosRows];
      } else if (this.isManifestLoaded) {
        filtered = this.manifestFilesData.filter(
          (item) =>
            item.nombre && item.nombre.toLowerCase().includes("rechazo"),
        );
      }
    } else if (this.isManifestLoaded) {
      if (this.currentTabId === "CORRECTOS") {
        filtered = this.manifestFilesData.filter(
          (item) =>
            item.nombre && item.nombre.toLowerCase().includes("correcto"),
        );
      } else if (this.currentTabId === "NUEVOS") {
        filtered = this.manifestFilesData.filter(
          (item) => item.nombre && item.nombre.toLowerCase().includes("nuevo"),
        );
      }
    } else {
      if (this.currentTabId === "CORRECTOS") {
        filtered = this.masterPendingData.filter(
          (item) =>
            item.estatus === "APROBADO" ||
            item.estatus === "PROCESADO" ||
            item.estatus === "PROCESO" ||
            item.estatus === "CONCILIADO",
        );
      } else if (this.currentTabId === "NUEVOS") {
        filtered = this.masterPendingData.filter(
          (item) =>
            (item.origen && item.origen.toLowerCase().includes("nuevo")) ||
            item.estatus === "NUEVO" ||
            item.tipo === "NUEVO",
        );
      }
    }
    this.actualizarAccionesTablaSDC();
    this.pendingTableData = filtered;
  }

  private actualizarAccionesTablaSDC(): void {
    const esTabRechazosONuevos =
      this.currentTabId === "REVISION" || this.currentTabId === "NUEVOS";

    const acciones = esTabRechazosONuevos
      ? [
        {
          name: "visualizar_sdc",
          icon: "fa-eye",
          tooltip: "Visualizar en Visor Seguro SDC",
          buttonClass: "btn-circular btn-teal-soft shadow-sm mr-2",
        },
        {
          name: "descargar_sdc",
          icon: "fa-cloud-download-alt",
          tooltip: "Descargar CSV en Contenedor SDC",
          buttonClass: "btn-circular btn-success-soft shadow-sm",
        },
      ]
      : [];

    const actual = (this.pendingTableConfig.actions || [])
      .map((a) => a.name)
      .join(",");
    const esperado = acciones.map((a) => a.name).join(",");

    if (
      actual !== esperado ||
      this.pendingTableConfig.hoverActions === esTabRechazosONuevos
    ) {
      this.pendingTableConfig = {
        ...this.pendingTableConfig,
        hoverActions: !esTabRechazosONuevos,
        actions: acciones,
      };
    }
  }

  public triggerFileSelect(input: HTMLInputElement): void {
    if (this.cargandoArchivos) return;
    input.click();
  }

  public onFileChange(event: any): void {
    const file = event.target.files[0];
    if (!file) return;

    // Validar tamaño (10MB)
    if (file.size > 10 * 1024 * 1024) {
      this.utilService.AlertMini(
        "top-end",
        "error",
        "El archivo supera los 10MB permitidos",
        3000,
      );
      return;
    }

    // Validar extensión
    const ext = file.name.split(".").pop()?.toLowerCase();
    if (ext !== "csv") {
      this.utilService.AlertMini(
        "top-end",
        "error",
        "Solo se permiten archivos CSV",
        3000,
      );
      return;
    }

    this.fileToUpload = file;
    this.validarYProcesarCSV(file);
  }

  private validarYProcesarCSV(file: File): void {
    const reader = new FileReader();
    reader.onload = (e: any) => {
      const text = e.target.result;
      const lines = text.split(/\r?\n/);
      if (lines.length <= 1) {
        this.utilService.AlertMini(
          "top-end",
          "error",
          "Archivo sin datos",
          2000,
        );
        return;
      }

      const header = lines[0].toLowerCase();
      this.headerOriginal = lines[0];
      const delimiter = header.includes(";") ? ";" : ",";
      const columns = header.split(delimiter).map((c: string) => c.trim());

      const required = [
        "cedula",
        "grado",
        "n_hijos",
        "fecha_ingreso",
        "f_ult_ascenso",
        "st_profesion",
        "anio_reconocido",
        "mes_reconocido",
        "dia_reconocido",
      ];
      const missing = required.filter((col) => !columns.includes(col));

      if (missing.length > 0) {
        this.utilService.AlertMini(
          "top-end",
          "error",
          `Columnas faltantes: ${missing.join(", ")}`,
          4000,
        );
        return;
      }

      this.analizarFechasCSV(lines, delimiter, columns);

      this.totalRegistros = lines.filter((l) => l.trim() !== "").length - 1;
      this.simularCarga();
    };
    reader.readAsText(file);
  }

  private simularCarga(): void {
    this.cargandoArchivos = true;
    this.progresoCarga = 0;

    const interval = setInterval(() => {
      this.progresoCarga += Math.floor(Math.random() * 15) + 5;
      if (this.progresoCarga >= 100) {
        this.progresoCarga = 100;
        clearInterval(interval);
        setTimeout(() => {
          this.cargandoArchivos = false;
          this.pasoActual = 3; // Paso de éxito
          this.mostrarDetalles = true;
        }, 800);
      }
    }, 200);
  }

  public procesarFinal(): void {
    const csvContent =
      this.headerOriginal + "\n" + this.lineasCorrectas.join("\n");
    const textEncoder = new TextEncoder();
    const bytes = textEncoder.encode(csvContent);

    // Simulando estado de carga
    this.cargandoArchivos = true;

    ZstdCodec.run((zstd: any) => {
      try {
        const simple = new zstd.Simple();
        const compressed = simple.compress(bytes);

        // IMPORTANTE: El array devuelto por zstd-codec es una vista de la memoria WASM.
        // Intentar pasarlo directo a un Blob causa un "DataCloneError".
        // Debemos copiarlo a un Uint8Array de Javascript normal.
        const safeArray = new Uint8Array(compressed);

        // Crear el archivo ZST
        const blob = new Blob([safeArray], { type: "application/zstd" });
        const file = new File([blob], "reporte_nomina.zst", {
          type: "application/zstd",
        });

        const formData = new FormData();
        formData.append("archivos", file);
        formData.append("identificador", "NOM-" + this.Componente);
        formData.append("return", "true");

        // Endpoint (FileService ya le agrega environment.API)
        const endpoint = "subirarchivos";

        this.fileService.uploadWithProgress(endpoint, formData).subscribe({
          next: (event: any) => {
            if (event.state === "LOADING") {
              this.progresoSubida = event.progress;
              this.estadoSubida = `Enviando archivo... ${event.progress}%`;
            } else if (event.state === "DONE") {
              this.cargandoArchivos = false;
              this.progresoSubida = 100;
              this.estadoSubida = "¡Completado!";
              this.utilService.AlertMini(
                "top-end",
                "success",
                "Nómina enviada y procesada con éxito",
                2500,
              );
              this.modalService.dismissAll();
              this.loadPendingData();

              this.registrarNominaColeccion(event.body);
            }
          },
          error: (error: any) => {
            console.error("Error uploading file:", error);
            this.cargandoArchivos = false;
            this.utilService.AlertMini(
              "top-end",
              "error",
              "Hubo un error al enviar la nómina",
              3000,
            );
          },
        });
      } catch (err) {
        console.error("Error during ZST compression:", err);
        this.cargandoArchivos = false;
        this.utilService.AlertMini(
          "top-end",
          "error",
          "Error al comprimir el archivo ZST",
          3000,
        );
      }
    });
  }

  private registrarNominaColeccion(uploadEventBody: any): void {
    const endpoint = "ccoleccion";

    // Se asegura un id para la cláusula 'donde'. Si la respuesta del servidor no tiene ID, se usa uno generado.
    const idRegistro = uploadEventBody?.id || `NOM-${new Date().getTime()}`;

    // Calculamos la taza como el porcentaje de OKs vs Total Procesado (evitando división por cero)
    const tazaCalculada =
      this.totalRegistros > 0
        ? Math.round((this.totalRegistrosCorrectos / this.totalRegistros) * 100)
        : 0;

    // Extendemos el body recibido con los nuevos atributos solicitados
    const objetoExtendido = {
      ...(uploadEventBody || {}),
      estatus: "PENDIENTE",
      procesados: this.totalRegistros,
      errores: this.totalErroresFechas,
      ok: this.totalRegistrosCorrectos,
      taza: tazaCalculada,
      origen: this.fileToUpload?.name || "Archivo Desconocido",
      componente: this.componenteSeleccionado || "Desconocido",
    };

    const body = {
      coleccion: "file-fideicomitentes",
      objeto: objetoExtendido,
      donde: `{\"id\":\"${idRegistro}\"}`,
      driver: "MGDBA",
      upsert: true,
    };

    this.apiService.post(endpoint, body).subscribe({
      next: (resp) => {
        console.log("[Cargar Nómina] Nómina cargada con éxito:", resp);
        this.loadPendingData();
      },
      error: (err) => {
        console.error("[Cargar Nómina] Error al registrar en ccoleccion:", err);
        this.utilService.AlertMini(
          "top-end",
          "error",
          "Error al procesar la colección",
          3000,
        );
      },
    });
  }

  public confirmarCSV(): void {
    this.utilService.downloadCSV(this.pendingTableData, "nomina.csv");
    this.modalService.dismissAll();
  }

  public onPendingTableAction(event: any): void {
    this.selectedItem = event.row;
    if (event.actionName === "procesar") {
      this.modalService.open(this.modalAprobar, {
        centered: true,
        size: "md",
        windowClass: "pastel-modal",
      });
    } else if (
      event.actionName === "visualizar_sdc" ||
      event.actionName === "descargar_sdc"
    ) {
      this.abrirCsvEnVisorSeguroSDC(event.row);
    } else if (event.actionName === "ver") {
      if (
        event.row?.isManifestFile ||
        event.row?.isErrFideicomitentes ||
        this.currentTabId === "REVISION" ||
        this.currentTabId === "NUEVOS"
      ) {
        this.abrirCsvEnVisorSeguroSDC(event.row);
      } else {
        alert(`Ver documento de ${event.row.id}`);
      }
    }
  }

  public onPendingTableRowClick(row: any): void {
    if (
      (this.currentTabId === "REVISION" || this.currentTabId === "NUEVOS") &&
      (row?.isManifestFile || row?.isErrFideicomitentes)
    ) {
      this.abrirCsvEnVisorSeguroSDC(row);
    }
  }

  private async cargarRechazosErrFideicomitentes(
    compOverride?: string,
  ): Promise<any[]> {
    const compCodigo = obtenerCodigoComponente(
      compOverride ||
        this.componenteSeleccionado ||
        obtenerCodigoComponente() ||
        this.notificacionesFileFideicomitentes[0]?.componente ||
        "",
    );
    if (!compCodigo) {
      this.rechazosErrFideicomitentes = [];
      this.rechazosErrNoBorrador = [];
      this.rechazosNotificadosRows = [];
      this.rechazosErrRow = null;
      return [];
    }

    const payload = {
      funcion: environment.funcion.CONSULTAR_RECHAZOS_FIDEICOMITENTES,
      parametros: compCodigo,
    };

    try {
      const data: any = await firstValueFrom(
        this.apiService.post("crud", payload),
      );
      const todos = this.extraerListaErrFideicomitentes(data).filter(
        (item: any) => {
          if (!item || !(item.cedula || item.linea_base || item.linea)) {
            return false;
          }
          const itemComp = item.componente
            ? obtenerCodigoComponente(String(item.componente))
            : compCodigo;
          return !itemComp || itemComp === compCodigo;
        },
      );

      this.rechazosErrNoBorrador = todos;
      this.rechazosErrFideicomitentes = todos;

      this.sincronizarFilaRechazosErr();
      this.filtrarDatosPorTab();
      this.cdr.detectChanges();
      return this.rechazosErrFideicomitentes;
    } catch (err) {
      console.error(
        "[Cargar Nómina] Error al consultar err-fideicomitentes:",
        err,
      );
      this.sincronizarFilaRechazosErr();
      this.filtrarDatosPorTab();
      this.cdr.detectChanges();
      return this.rechazosErrFideicomitentes;
    }
  }

  private actualizarEstadoNotificacionDesdeFilas(filas: any[]): void {
    if (!filas.length) {
      this.ultimoLoteNotificado = null;
      this.tieneNotificacionRechazosNoLeida = false;
      return;
    }

    const masReciente = filas[0];
    const tieneNoLeidos = filas.some((f) => Boolean(f?.tieneNoLeidos));
    this.tieneNotificacionRechazosNoLeida = tieneNoLeidos;

    this.ultimoLoteNotificado = {
      loteId: String(masReciente.loteAuditoriaId || masReciente.id || ""),
      total: Number(masReciente.procesados || masReciente.errores || 0),
      auditor: String(masReciente.responsable || "PRESTACIONES"),
      fecha: String(masReciente.fecha || new Date().toISOString()),
      observacion: String(masReciente.observacion || ""),
      leido: !tieneNoLeidos,
    };

    if (
      tieneNoLeidos &&
      !this.alertaNotificacionMostrada &&
      !this.tieneNominaEnRevision() &&
      this.tieneNominaProcesada()
    ) {
      this.alertaNotificacionMostrada = true;
      this.utilService.AlertMini(
        "top-end",
        "warning",
        `Auditoría finalizada por Prestaciones: ${this.ultimoLoteNotificado.total} inconsistencia(s) disponibles en Revisión`,
        4500,
      );
    }
  }

  private async registrarAcuseReciboRechazos(
    lista: any[],
    notificacionFileDoc?: any,
  ): Promise<void> {
    const pendientesAcuse = (lista || []).filter(
      (item) => item?.id && item?.leido_componente === false,
    );
    const pendienteFileDoc =
      notificacionFileDoc?.id && notificacionFileDoc?.leido_componente === false;

    if (!pendientesAcuse.length && !pendienteFileDoc) return;

    const fechaLectura = new Date().toISOString();
    const usuarioComp =
      this.loginService.Usuario?.usuario ||
      this.loginService.Usuario?.login ||
      this.Componente ||
      "COMPONENTE";

    for (const item of pendientesAcuse) {
      const docLeido = {
        ...item,
        leido_componente: true,
        fecha_lectura: fechaLectura,
        usuario_componente: usuarioComp,
      };
      delete docLeido._id;

      try {
        await firstValueFrom(
          this.apiService.post("ccoleccion", {
            coleccion: "err-fideicomitentes",
            objeto: docLeido,
            donde: `{\"id\":\"${item.id}\"}`,
            driver: "MGDBA",
            upsert: true,
          }),
        );
      } catch (err) {
        console.warn(
          "[Cargar Nómina] Error al registrar acuse de recibo en err-fideicomitentes:",
          err,
        );
      }
    }

    if (pendienteFileDoc) {
      const docNotif = {
        ...notificacionFileDoc,
        leido_componente: true,
        fecha_lectura: fechaLectura,
        usuario_componente: usuarioComp,
      };
      delete docNotif._id;

      try {
        await firstValueFrom(
          this.apiService.post("ccoleccion", {
            coleccion: "file-fideicomitentes",
            objeto: docNotif,
            donde: `{\"id\":\"${notificacionFileDoc.id}\"}`,
            driver: "MGDBA",
            upsert: true,
          }),
        );
      } catch (err) {
        console.warn(
          "[Cargar Nómina] Error al registrar acuse de recibo en file-fideicomitentes:",
          err,
        );
      }

      this.notificacionesFileFideicomitentes =
        this.notificacionesFileFideicomitentes.map((n) =>
          n?.id === notificacionFileDoc.id
            ? {
                ...n,
                leido_componente: true,
                fecha_lectura: n.fecha_lectura || fechaLectura,
                usuario_componente: n.usuario_componente || usuarioComp,
              }
            : n,
        );
    }

    if (pendientesAcuse.length) {
      const idsLeidos = new Set(pendientesAcuse.map((p) => p.id));
      this.rechazosErrFideicomitentes = this.rechazosErrFideicomitentes.map(
        (r) =>
          idsLeidos.has(r.id)
            ? {
                ...r,
                leido_componente: true,
                fecha_lectura: r.fecha_lectura || fechaLectura,
                usuario_componente: r.usuario_componente || usuarioComp,
              }
            : r,
      );
    }

    this.sincronizarFilaRechazosErr();
    this.filtrarDatosPorTab();
    this.cdr.detectChanges();
  }

  private extraerListaErrFideicomitentes(data: any): any[] {
    if (!data) return [];
    if (typeof data === "string") {
      try {
        return this.extraerListaErrFideicomitentes(JSON.parse(data));
      } catch {
        return [];
      }
    }
    if (Array.isArray(data)) return data;
    if (Array.isArray(data["err-fideicomitentes"])) {
      return data["err-fideicomitentes"];
    }
    if (Array.isArray(data.Cuerpo)) return data.Cuerpo;
    if (data.Cuerpo && Array.isArray(data.Cuerpo["err-fideicomitentes"])) {
      return data.Cuerpo["err-fideicomitentes"];
    }
    if (typeof data.rs === "string") {
      try {
        return this.extraerListaErrFideicomitentes(JSON.parse(data.rs));
      } catch {
        // continuar evaluando otras llaves
      }
    }
    if (Array.isArray(data.rs)) return data.rs;
    if (Array.isArray(data.contenido)) return data.contenido;
    if (Array.isArray(data.datos)) return data.datos;
    if (Array.isArray(data.listado)) return data.listado;
    if (
      typeof data === "object" &&
      (data.cedula || data.linea_base || data.linea)
    ) {
      return [data];
    }
    return [];
  }

  private sincronizarFilaRechazosErr(): void {
    const compCodigo =
      this.componenteSeleccionado || obtenerCodigoComponente() || "N/A";
    const fallbackLoteKey = `RECHAZOS-${compCodigo}`;

    const lotesMap = new Map<
      string,
      {
        loteId: string;
        nombreArchivo: string;
        responsable: string;
        observacion: string;
        fechaLote: string;
        total: number;
        tieneNoLeidos: boolean;
        notificacionFileDoc?: any;
        errItems: any[];
      }
    >();

    // 1. Incorporar lotes oficiales notificados desde file-fideicomitentes (NOTIFICACION_RECHAZOS)
    this.notificacionesFileFideicomitentes.forEach((doc) => {
      const loteId = String(
        doc?.lote_auditoria_id || doc?.id || fallbackLoteKey,
      ).trim();
      const fechaLote = String(
        doc?.fecha_notificacion || doc?.fecha || new Date().toISOString(),
      );
      const fechaTag = fechaLote.split("T")[0].replace(/-/g, "");
      const nombreArchivo = String(
        doc?.origen || `rechazos_${compCodigo}_${fechaTag}.csv`,
      ).trim();
      const itemsDelDoc = Array.isArray(doc?.rechazos_lote)
        ? doc.rechazos_lote
        : [];
      const total =
        Number(doc?.procesados || doc?.errores || 0) || itemsDelDoc.length;
      const responsable = String(
        doc?.responsable || doc?.usuario || "PRESTACIONES",
      );
      const observacion = String(doc?.observacion_lote || "");
      const tieneNoLeidos = doc?.leido_componente === false;

      lotesMap.set(loteId, {
        loteId,
        nombreArchivo,
        responsable,
        observacion,
        fechaLote,
        total,
        tieneNoLeidos,
        notificacionFileDoc: doc,
        errItems: itemsDelDoc,
      });
    });

    // 2. Agrupar y fusionar rechazos notificados desde err-fideicomitentes
    const gruposErr = new Map<string, any[]>();
    this.rechazosErrFideicomitentes.forEach((item) => {
      const loteKey = String(
        item?.lote_auditoria_id || fallbackLoteKey,
      ).trim();
      if (!gruposErr.has(loteKey)) {
        gruposErr.set(loteKey, []);
      }
      gruposErr.get(loteKey)!.push(item);
    });

    const loteMasRecienteFile =
      Array.from(lotesMap.values()).sort((a, b) =>
        b.fechaLote.localeCompare(a.fechaLote),
      )[0] || null;

    gruposErr.forEach((items, loteId) => {
      const ordenados = [...items].sort((a, b) =>
        String(b?.fecha_notificacion || b?.fecha || "").localeCompare(
          String(a?.fecha_notificacion || a?.fecha || ""),
        ),
      );
      const ref = ordenados[0];
      const fechaLote = String(
        ref?.fecha_notificacion || ref?.fecha || new Date().toISOString(),
      );
      const fechaTag = fechaLote.split("T")[0].replace(/-/g, "");
      const nombreArchivo = `rechazos_${compCodigo}_${fechaTag}.csv`;
      const responsable = String(ref?.usuario || "PRESTACIONES");
      const observacion = String(ref?.observacion_lote || "");
      const tieneNoLeidos = items.some((i) => i?.leido_componente === false);

      // Si err-fideicomitentes vino sin lote_auditoria_id pero ya existe un lote notificado en file-fideicomitentes, enlazarlo sin duplicar fila
      if (loteId === fallbackLoteKey && loteMasRecienteFile) {
        loteMasRecienteFile.errItems = items;
        if (!loteMasRecienteFile.total) {
          loteMasRecienteFile.total = items.length;
        }
        loteMasRecienteFile.tieneNoLeidos =
          loteMasRecienteFile.tieneNoLeidos || tieneNoLeidos;
        return;
      }

      const existente = lotesMap.get(loteId);
      if (existente) {
        existente.errItems = items;
        existente.total = items.length || existente.total;
        existente.tieneNoLeidos = existente.tieneNoLeidos || tieneNoLeidos;
        if (!existente.observacion && observacion) {
          existente.observacion = observacion;
        }
      } else {
        lotesMap.set(loteId, {
          loteId,
          nombreArchivo,
          responsable,
          observacion,
          fechaLote,
          total: items.length,
          tieneNoLeidos,
          errItems: items,
        });
      }
    });

    // Si existen lotes en file-fideicomitentes que quedaron con errItems vacío (porque err-fideicomitentes tiene otro lote_auditoria_id o no lo proyecta),
    // asociarles todos los rechazos del componente recibidos de IPSFA_CRechazosFideicomitentes
    if (this.rechazosErrFideicomitentes.length > 0) {
      lotesMap.forEach((lote) => {
        if (!lote.errItems || lote.errItems.length === 0) {
          lote.errItems = [...this.rechazosErrFideicomitentes];
          if (!lote.total) {
            lote.total = this.rechazosErrFideicomitentes.length;
          }
        }
      });
    }

    if (!lotesMap.size) {
      this.rechazosNotificadosRows = [];
      this.rechazosErrRow = null;
      this.actualizarEstadoNotificacionDesdeFilas([]);
      return;
    }

    const filas = Array.from(lotesMap.values()).map((lote) => {
      const total = lote.total || lote.errItems.length;
      const estatusBadge = lote.tieneNoLeidos
        ? `<span class="badge badge-pill px-2 py-1" style="font-size: 0.75rem; background: rgba(239, 68, 68, 0.12); color: #dc2626; border: 1px solid rgba(239, 68, 68, 0.3);"><i class="fas fa-bell mr-1"></i>Nuevo · ${total} inconsistencia${total === 1 ? "" : "s"}</span>`
        : `<span class="badge badge-pill px-2 py-1" style="font-size: 0.75rem; background: rgba(245, 158, 11, 0.12); color: #b45309; border: 1px solid rgba(245, 158, 11, 0.3);"><i class="fas fa-check-circle mr-1"></i>Recibido · ${total} inconsistencia${total === 1 ? "" : "s"}</span>`;

      return {
        id: lote.loteId,
        loteAuditoriaId: lote.loteId,
        nombre: lote.nombreArchivo,
        origen: lote.nombreArchivo,
        componente: compCodigo,
        responsable: lote.responsable,
        observacion: lote.observacion,
        estatus: "NOTIFICADO",
        procesados: total,
        errores: total,
        fecha: lote.fechaLote,
        tieneNoLeidos: lote.tieneNoLeidos,
        isErrFideicomitentes: true,
        notificacionFileDoc: lote.notificacionFileDoc || null,
        errItems: lote.errItems,
        idFormat: `<div class="d-flex flex-column align-items-start"><span class="text-dark font-weight-600 mb-1" style="font-size: 0.9rem;">${lote.loteId}</span><small class="text-muted text-truncate" style="font-size: 0.72rem; max-width: 190px;" title="${lote.responsable}"><i class="fas fa-user-shield mr-1 text-primary-teal"></i>${lote.responsable}</small></div>`,
        componenteFormat: this.getComponentBadge(compCodigo),
        origenFormat: `<span class="text-dark font-weight-600" style="font-size: 0.9rem;"><i class="fas fa-file-excel text-danger mr-1"></i>${lote.nombreArchivo}</span>`,
        cantidadFormat: `<span class="text-danger font-weight-700" style="font-size: 0.9rem;">${total}</span>`,
        fechaFormat: this.utilService.formatFechaRelativa(lote.fechaLote),
        estatusFormat: estatusBadge,
      };
    });

    filas.sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
    this.rechazosNotificadosRows = filas;
    this.rechazosErrRow = filas[0] || null;
    this.actualizarEstadoNotificacionDesdeFilas(filas);
  }

  public async abrirCsvEnVisorSeguroSDC(row?: any): Promise<void> {
    if (this.procesandoCsvSDC) return;

    const nombreLower = String(row?.nombre || row?.archivo || "").toLowerCase();
    const esRechazos =
      Boolean(row?.isErrFideicomitentes) ||
      this.currentTabId === "REVISION" ||
      nombreLower.includes("rechazo");

    this.procesandoCsvSDC = true;
    this.cdr.detectChanges();

    try {
      // 1. Regla oficial: rechazos.csv SIEMPRE se genera desde la colección MongoDB err-fideicomitentes (notificados)
      if (esRechazos) {
        await this.generarCsvRechazosEnVisorSDC(row);
        return;
      }

      // 2. Nuevos fideicomitentes: intentar archivo del manifiesto (con ZSTD defensivo) o generar desde IPSFA_CTmpComponente
      if (row?.isManifestFile) {
        const descargado = await this.intentarDescargarArchivoManifiesto(row);
        if (descargado) {
          this.utilService.openCsvInContainer(
            descargado.content,
            descargado.fileName,
          );
          this.utilService.AlertMini(
            "top-end",
            "success",
            `Archivo ${descargado.fileName} abierto en el Visor Seguro SDC`,
            2500,
          );
          return;
        }
      }

      await this.generarCsvNuevosEnVisorSDC();
    } catch (err) {
      console.error("[Cargar Nómina] Error generando CSV para Visor SDC:", err);
      this.utilService.AlertMini(
        "top-end",
        "error",
        "No se pudo generar el archivo CSV para el Visor Seguro SDC",
        3000,
      );
    } finally {
      this.procesandoCsvSDC = false;
      this.cdr.detectChanges();
    }
  }

  private async intentarDescargarArchivoManifiesto(
    row: any,
  ): Promise<{ fileName: string; content: string } | null> {
    const compCodigo =
      this.componenteSeleccionado || obtenerCodigoComponente() || "";
    const urlDirecta = String(row?.url || row?.download_url || "").trim();
    let ruta = String(
      row?.ruta ||
      row?.directorio ||
      row?.carpeta ||
      row?.path ||
      this.manifestMetadata?.ruta ||
      this.manifestMetadata?.directorio ||
      this.manifestMetadata?.carpeta ||
      "",
    ).trim();
    let archivo = String(row?.archivo || row?.nombre || "").trim();

    if (!urlDirecta && !archivo) return null;

    if (
      ruta &&
      !ruta.endsWith("/") &&
      (ruta.endsWith(".csv") || ruta.endsWith(".zst") || ruta.endsWith(archivo))
    ) {
      const idx = ruta.lastIndexOf("/");
      if (idx !== -1) {
        if (!archivo) archivo = ruta.substring(idx + 1);
        ruta = ruta.substring(0, idx + 1);
      } else {
        ruta = "";
      }
    }
    if (!ruta && compCodigo) {
      ruta = `fideicomitentes/${compCodigo}/`;
    } else if (ruta && !ruta.endsWith("/")) {
      ruta = `${ruta}/`;
    }

    try {
      const blob = urlDirecta
        ? await firstValueFrom(this.apiService.getFile(urlDirecta))
        : await firstValueFrom(
          this.apiService.postBlob("dwscdn", { ruta, archivo }),
        );

      if (!blob || blob.size === 0) return null;

      const rawBytes = new Uint8Array(await blob.arrayBuffer());
      const finalBytes = await this.descomprimirZstdSiAplica(
        rawBytes,
        archivo || urlDirecta,
      );

      let content = new TextDecoder("utf-8").decode(finalBytes);
      if (content.charCodeAt(0) === 0xfeff) {
        content = content.slice(1);
      }
      if (!content.trim()) return null;

      let fileName = (archivo || row?.nombre || "reporte.csv").trim();
      if (fileName.toLowerCase().endsWith(".zst")) {
        fileName = fileName.slice(0, -4);
      }
      if (!fileName.toLowerCase().endsWith(".csv")) {
        fileName = `${fileName}.csv`;
      }

      return { fileName, content };
    } catch {
      return null;
    }
  }

  private async descomprimirZstdSiAplica(
    bytes: Uint8Array,
    fileName: string,
  ): Promise<Uint8Array> {
    const tieneMagicZstd =
      bytes.length >= 4 &&
      bytes[0] === 0x28 &&
      bytes[1] === 0xb5 &&
      bytes[2] === 0x2f &&
      bytes[3] === 0xfd;
    if (!tieneMagicZstd && !fileName.toLowerCase().endsWith(".zst")) {
      return bytes;
    }

    return new Promise<Uint8Array>((resolve, reject) => {
      ZstdCodec.run((zstd: any) => {
        try {
          const simple = new zstd.Simple();
          const decompressedWasm = simple.decompress(bytes);
          // Copia defensiva fuera de memoria WASM (evita DataCloneError)
          const safeArray = new Uint8Array(decompressedWasm);
          resolve(safeArray);
        } catch (err) {
          reject(err);
        }
      });
    });
  }

  private async intentarDescargarArchivoNotificacion(
    doc: any,
  ): Promise<{ fileName: string; content: string } | null> {
    if (!doc) return null;
    const msj = String(doc?.msj || "");
    const rutaFromMsj = msj.includes("|") ? msj.split("|")[1]?.trim() || "" : "";
    const contenido0 =
      Array.isArray(doc?.contenido) && doc.contenido.length > 0
        ? String(doc.contenido[0] || "")
        : "";
    const archivoFromContenido = contenido0.includes("|")
      ? contenido0.split("|")[1]?.trim() || ""
      : contenido0.trim();

    const archivo =
      archivoFromContenido || String(doc?.archivo_respaldo || "").trim();
    const ruta = rutaFromMsj || String(doc?.ruta || "").trim();

    if (!archivo) return null;

    return this.intentarDescargarArchivoManifiesto({
      ruta,
      archivo,
      nombre: doc?.origen || archivo,
    });
  }

  private getComponenteInt(codigo: string): number {
    switch (obtenerCodigoComponente(codigo)) {
      case "EJ":
        return 1;
      case "AR":
        return 2;
      case "AV":
        return 3;
      case "GN":
        return 4;
      default:
        return 0;
    }
  }

  private async consultarRechazosRevisionStream(
    codigoComponente: string,
    limite: number = 0,
  ): Promise<any[]> {
    const compId = this.getComponenteInt(codigoComponente);
    if (!compId) return [];

    const payload = {
      funcion: environment.funcion.LISTAR_REVISION_FIDEICOMITENTES,
      parametros: compId.toString(),
    };

    const acumulados: any[] = [];

    try {
      await this.apiService.postStream("crudstream", payload, (item: any) => {
        if (!item || !Array.isArray(item.listado)) return;
        item.listado.forEach((element: any) => {
          if (!element) return;
          const linea = String(element.linea || "").trim();
          const cedula = String(
            element.cedula || (linea ? linea.split(/[;,]/)[0] : ""),
          ).trim();
          if (!cedula && !linea) return;

          let motivoTexto = "DISCREPANCIA DETECTADA EN AUDITORÍA";
          if (element.motivo) {
            if (typeof element.motivo === "string") {
              motivoTexto = element.motivo.toUpperCase();
            } else if (
              Array.isArray(element.motivo.campos) &&
              element.motivo.campos.length > 0
            ) {
              motivoTexto = element.motivo.campos
                .map(
                  (c: any) =>
                    `${c.campo || ""}: CSV(${c.valor_csv ?? ""}) vs IPSFA(${c.valor_sssifanb ?? ""})`,
                )
                .join(" | ")
                .toUpperCase();
            } else if (
              Array.isArray(element.motivo.categorias) &&
              element.motivo.categorias.length > 0
            ) {
              motivoTexto = `DISCREPANCIA EN ${element.motivo.categorias.join(", ").toUpperCase()}`;
            }
          }

          acumulados.push({
            cedula,
            linea_base: linea,
            motivo: motivoTexto,
            componente: codigoComponente,
            status: "RECHAZADO",
          });
        });
      });
    } catch (err) {
      console.warn(
        "[Cargar Nómina] Error consultando respaldo desde IPSFA_CRevisionFidecomimites:",
        err,
      );
    }

    if (limite > 0 && acumulados.length > limite) {
      return acumulados.slice(0, limite);
    }
    return acumulados;
  }

  private async generarCsvRechazosEnVisorSDC(row?: any): Promise<void> {
    const compCodigo = obtenerCodigoComponente(
      row?.componente ||
        row?.notificacionFileDoc?.componente ||
        this.componenteSeleccionado ||
        obtenerCodigoComponente() ||
        "NA",
    );

    // Nivel 1: Datos de rechazos almacenados directamente en el lote de file-fideicomitentes
    let rawList: any[] = [];
    if (
      Array.isArray(row?.notificacionFileDoc?.rechazos_lote) &&
      row.notificacionFileDoc.rechazos_lote.length > 0
    ) {
      rawList = row.notificacionFileDoc.rechazos_lote;
    } else if (
      Array.isArray(row?.rechazos_lote) &&
      row.rechazos_lote.length > 0
    ) {
      rawList = row.rechazos_lote;
    } else if (Array.isArray(row?.errItems) && row.errItems.length > 0) {
      rawList = row.errItems;
    }

    // Nivel 2: Consultar err-fideicomitentes vía IPSFA_CRechazosFideicomitentes por componente
    if (!rawList.length) {
      const todosNotificados = await this.cargarRechazosErrFideicomitentes(
        compCodigo,
      );
      const loteFiltro = row?.loteAuditoriaId
        ? String(row.loteAuditoriaId).trim()
        : "";
      rawList = loteFiltro
        ? todosNotificados.filter(
            (item: any) =>
              String(
                item?.lote_auditoria_id || `RECHAZOS-${compCodigo}`,
              ).trim() === loteFiltro,
          )
        : todosNotificados;

      if (!rawList.length && todosNotificados.length > 0) {
        rawList = todosNotificados;
      }

      if (!rawList.length && this.rechazosErrNoBorrador.length) {
        rawList = this.rechazosErrNoBorrador;
      }
    }

    // Nivel 3: Respaldo desde IPSFA_CRevisionFidecomimites para lotes previos (ej. AUD-AR-...)
    if (!rawList.length) {
      const limiteLote = Number(
        row?.procesados ||
          row?.errores ||
          row?.notificacionFileDoc?.procesados ||
          0,
      );
      rawList = await this.consultarRechazosRevisionStream(
        compCodigo,
        limiteLote,
      );
    }

    if (!rawList.length) {
      this.utilService.AlertMini(
        "top-end",
        "info",
        `No existen rechazos registrados para el componente ${compCodigo}`,
        3000,
      );
      return;
    }

    const filas = rawList.map((item: any) => {
      const lineaBase = String(item.linea_base || item.linea || "").trim();
      const delimiter = lineaBase.includes(";") ? ";" : ",";
      const cols = lineaBase ? lineaBase.split(delimiter) : [];

      return {
        cedula: item.cedula || (cols[0] || "").trim(),
        grado: (cols[1] || "").trim(),
        n_hijos: (cols[2] || "").trim(),
        fecha_ingreso: (cols[3] || "").trim(),
        f_ult_ascenso: (cols[4] || "").trim(),
        st_profesion: (cols[5] || "").trim(),
        anio_reconocido: (cols[6] || "").trim(),
        mes_reconocido: (cols[7] || "").trim(),
        dia_reconocido: (cols[8] || "").trim(),
        motivo: item.motivo || "",
      };
    });

    const fechaTag = new Date().toISOString().split("T")[0].replace(/-/g, "");
    const filename =
      row?.nombre && String(row.nombre).toLowerCase().endsWith(".csv")
        ? String(row.nombre)
        : `rechazos_${compCodigo}_${fechaTag}.csv`;
    this.utilService.downloadCSV(filas, filename);
    void this.registrarAcuseReciboRechazos(rawList, row?.notificacionFileDoc);
    this.utilService.AlertMini(
      "top-end",
      "success",
      `${filename} (${filas.length} inconsistencia${filas.length === 1 ? "" : "s"}) abierto en Visor Seguro SDC`,
      2500,
    );
  }

  private getNombreComponenteMinusculas(codigo: string): string {
    switch ((codigo || "").toUpperCase()) {
      case "EJ":
        return "ejercito";
      case "AR":
        return "armada";
      case "AV":
        return "aviacion";
      case "GN":
        return "guardia";
      default:
        return (codigo || "").toLowerCase();
    }
  }

  private async generarCsvNuevosEnVisorSDC(): Promise<void> {
    const compCodigo =
      this.componenteSeleccionado || obtenerCodigoComponente() || "NA";
    const compParam = this.getNombreComponenteMinusculas(compCodigo);

    const payload = {
      funcion: environment.funcion.LISTAR_TMP_COMPONENTE,
      parametros: compParam,
    };

    const filasNuevos: Record<string, string>[] = [];
    const normFecha = (v: unknown): string => {
      if (v === null || v === undefined || v === "") return "";
      const s = String(v).trim();
      return s.includes("T") ? s.split("T")[0] : s;
    };

    await this.apiService.postStream("crudstream", payload, (element: any) => {
      if (!element) return;
      if (element.componente_id == null && element.grado_id == null) {
        filasNuevos.push({
          cedula: String(element.cedula ?? "").trim(),
          grado: String(element.grado ?? "").trim(),
          n_hijos: String(element.n_hijos ?? element.numero_hijos ?? "0").trim(),
          fecha_ingreso: normFecha(element.fecha_ingreso ?? element.f_ingreso),
          f_ult_ascenso: normFecha(
            element.f_ult_ascenso ?? element.fecha_ultimo_ascenso,
          ),
          st_profesion: String(
            element.st_profesion ?? element.profesion ?? "0",
          ).trim(),
          anio_reconocido: String(element.anio_reconocido ?? "0").trim(),
          mes_reconocido: String(element.mes_reconocido ?? "0").trim(),
          dia_reconocido: String(element.dia_reconocido ?? "0").trim(),
        });
      }
    });

    if (!filasNuevos.length) {
      this.utilService.AlertMini(
        "top-end",
        "info",
        `No existen fideicomitentes nuevos pendientes para ${compCodigo}`,
        3000,
      );
      return;
    }

    const fechaTag = new Date().toISOString().split("T")[0].replace(/-/g, "");
    const filename = `NUEVOS_${compCodigo}_${fechaTag}.csv`;
    this.utilService.downloadCSV(filasNuevos, filename);
    this.utilService.AlertMini(
      "top-end",
      "success",
      `${filename} (${filasNuevos.length} registros) abierto en Visor Seguro SDC`,
      2500,
    );
  }

  public confirmarAprobacion(): void {
    alert(`Registro ${this.selectedItem?.id} aprobado.`);
    this.modalService.dismissAll();
  }

  public confirmarRechazo(): void {
    alert(`Registro ${this.selectedItem?.id} rechazado.`);
    this.modalService.dismissAll();
  }

  public nuevoFideicomitente(): void {
    this.pasoActual = 1;
    this.tipoNominaSeleccionado = "PERSONAL MILITAR ACTIVO";

    // Obtener componente militar del sessionStorage normalizado
    this.componenteSeleccionado = obtenerCodigoComponente();

    // Obtener fecha actual en formato YYYY-MM-DD
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, "0");
    const dd = String(today.getDate()).padStart(2, "0");
    this.fechaRegistro = `${yyyy}-${mm}-${dd}`;

    this.mostrarDetalles = false;
    this.fileToUpload = null;
    this.cargandoArchivos = false;
    this.progresoCarga = 0;
    this.progresoSubida = 0;
    this.estadoSubida = "";
    this.erroresFechas = [];
    this.totalErroresFechas = 0;
    this.lineasCorrectas = [];
    this.totalRegistrosCorrectos = 0;
    this.totalRegistros = 0;
    this.modalService.open(this.modalNuevo, {
      centered: true,
      size: "lg",
      windowClass: "pastel-modal",
    });

    this.listaHomologadaGrados();
  }

  public siguientePaso(): void {
    if (
      !this.tipoNominaSeleccionado ||
      !this.componenteSeleccionado ||
      !this.fechaRegistro
    ) {
      this.utilService.AlertMini(
        "top-end",
        "error",
        "El tipo de nómina, componente y fecha son obligatorios",
        3000,
      );
      return;
    }
    this.pasoActual = 2;
  }

  public procesarNuevo(): void {
    alert("Registro creado con éxito.");
    this.modalService.dismissAll();
  }

  public descargarErroresCSV(): void {
    if (this.erroresFechas.length === 0) return;

    const dataToExport = this.erroresFechas.map((err) => ({
      Linea: err.linea,
      Cedula: err.cedula,
      Columna: err.columna,
      Valor_Errado: err.valor,
      Detalle_Error: err.detalle,
    }));

    this.utilService.downloadCSV(dataToExport, "SSS001-ERR.csv");
  }

  public descargarCorrectosCSV(): void {
    if (this.lineasCorrectas.length === 0) return;

    const csvContent =
      this.headerOriginal + "\n" + this.lineasCorrectas.join("\n");
    const csvBase64 = btoa(unescape(encodeURIComponent("\ufeff" + csvContent)));
    const csvDataUri = `data:text/csv;base64,${csvBase64}`;
    const filename = "SSS001-OK.csv";

    if (window.parent && window !== window.parent) {
      window.parent.postMessage(
        {
          type: "OPEN_CSV",
          payload: {
            fileName: filename,
            data: csvDataUri,
          },
        },
        "*",
      );
    } else {
      const blob = new Blob(["\ufeff" + csvContent], {
        type: "text/csv;charset=utf-8;",
      });
      const link = document.createElement("a");
      if (link.download !== undefined) {
        const url = URL.createObjectURL(blob);
        link.setAttribute("href", url);
        link.setAttribute("download", filename);
        link.style.visibility = "hidden";
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      }
    }
  }

  private analizarFechasCSV(
    lines: string[],
    delimiter: string,
    columns: string[],
  ): void {
    this.erroresFechas = [];
    this.lineasCorrectas = [];
    this.columnasPrevia = columns;
    this.lineasCorrectasPrevia = [];
    const cedulaIndex = columns.indexOf("cedula");
    const gradoIndex = columns.indexOf("grado");

    // Identify all date columns
    const dateColumnIndexes: number[] = [];
    columns.forEach((col, idx) => {
      if (this.utilService.isDateColumn(col)) {
        dateColumnIndexes.push(idx);
      }
    });

    // First pass: count occurrences of each cedula to find duplicates
    const cedulaOccurrences = new Map<string, number[]>();
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      const cells = this.utilService.parseCSVLine(line, delimiter);
      const cedula =
        cedulaIndex !== -1 && cells[cedulaIndex]
          ? cells[cedulaIndex].trim()
          : "N/A";
      if (cedula && cedula !== "N/A") {
        if (!cedulaOccurrences.has(cedula)) {
          cedulaOccurrences.set(cedula, []);
        }
        cedulaOccurrences.get(cedula)!.push(i);
      }
    }

    // Loop through each line (excluding header)
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;

      const cells = this.utilService.parseCSVLine(line, delimiter);
      const cedula =
        cedulaIndex !== -1 && cells[cedulaIndex]
          ? cells[cedulaIndex].trim()
          : "N/A";
      const isDuplicate =
        cedula &&
        cedula !== "N/A" &&
        (cedulaOccurrences.get(cedula)?.length || 0) > 1;
      let hasError = false;
      // Homologar el grado: desde homologacion a cpace
      if (gradoIndex !== -1 && cells[gradoIndex]) {
        const rawGrado = cells[gradoIndex].trim();
        const found = this.validacionHomologada.find(
          (g: any) =>
            String(g.homologacion) === rawGrado ||
            String(g.codigo) === rawGrado,
        );
        if (found && found.cpace !== undefined && found.cpace !== null) {
          cells[gradoIndex] = String(found.cpace);
        }
      }

      // Check all identified date columns for this row
      dateColumnIndexes.forEach((colIdx) => {
        const rawValue = cells[colIdx] ? cells[colIdx].trim() : "";
        const normalizedValue =
          this.utilService.parseAndNormalizeDate(rawValue);
        cells[colIdx] = normalizedValue; // Update the cell in the array

        if (!this.utilService.isValidDateYYYYMMDD(normalizedValue)) {
          hasError = true;
          this.erroresFechas.push({
            linea: i + 1, // Line number (header is line 1, first data is line 2)
            cedula: cedula,
            columna: columns[colIdx],
            valor: rawValue || "[Vacío]",
            detalle: "Formato incorrecto. Se espera DD/MM/AAAA o AAAA-MM-DD",
          });
        }
      });

      if (isDuplicate) {
        hasError = true;
        this.erroresFechas.push({
          linea: i + 1,
          cedula: cedula,
          columna: "cedula",
          valor: cedula,
          detalle: "Cédula duplicada en el archivo",
        });
      }

      if (!hasError) {
        // Reconstruct the line with normalized dates
        const newLine = cells
          .map((cell) => {
            if (
              cell.includes(delimiter) ||
              cell.includes('"') ||
              cell.includes("\n") ||
              cell.includes("\r")
            ) {
              const escaped = cell.replace(/"/g, '""');
              return `"${escaped}"`;
            }
            return cell;
          })
          .join(delimiter);
        this.lineasCorrectas.push(newLine);

        if (this.lineasCorrectasPrevia.length < 10) {
          this.lineasCorrectasPrevia.push([...cells]);
        }
      }
    }
    this.totalErroresFechas = this.erroresFechas.length;
    this.totalRegistrosCorrectos = this.lineasCorrectas.length;
  }

  public isDateValue(cell: string): boolean {
    return this.utilService.isDateValue(cell);
  }

  private getComponentBadge(comp: string): string {
    const colors: any = {
      EJ: "text-danger",
      EJB: "text-danger",
      AR: "text-info",
      ARB: "text-info",
      AV: "text-primary",
      AMB: "text-primary",
      GN: "text-success",
      GNB: "text-success",
    };
    const colorClass = colors[comp] || "text-muted";
    return `<span class="font-weight-600 ${colorClass}" style="font-size: 0.9rem;"><i class="fas fa-circle mr-1" style="font-size: 0.4rem; vertical-align: middle; margin-bottom: 2px;"></i>${comp}</span>`;
  }

  private getStatusBadge(estatus: string): string {
    let icon = "fa-clock";
    let colorClass = "text-warning";

    switch (estatus) {
      case "APROBADO":
      case "PROCESADO":
        icon = "fa-check-circle";
        colorClass = "text-success";
        break;
      case "EN REVISIÓN":
      case "EN REVISION":
        icon = "fa-search";
        colorClass = "text-info";
        break;
      case "RECHAZADA":
      case "RECHAZADO":
      case "ERROR":
        icon = "fa-times-circle";
        colorClass = "text-danger";
        break;
      case "PENDIENTE":
      case "EN PROCESO":
      default:
        icon = "fa-clock";
        colorClass = "text-warning";
        break;
    }

    return `<span class="font-weight-600 ${colorClass}" style="font-size: 0.9rem;"><i class="fas ${icon} mr-1"></i>${estatus}</span>`;
  }

  public getNombreComponenteCompleto(): string {
    const comp = (sessionStorage.getItem("existe_componente") || "")
      .trim()
      .toUpperCase();
    if (comp.includes("EJERCITO") || comp.includes("EJÉRCITO") || comp === "EJ")
      return "EJÉRCITO BOLIVARIANO";
    if (comp.includes("ARMADA") || comp === "AR") return "ARMADA BOLIVARIANA";
    if (comp.includes("AVIACION") || comp.includes("AVIACIÓN") || comp === "AV")
      return "AVIACIÓN MILITAR BOLIVARIANA";
    if (comp.includes("GUARDIA") || comp.includes("GNB") || comp === "GN")
      return "GUARDIA NACIONAL BOLIVARIANA";
    return comp || "TODOS LOS COMPONENTES";
  }

  public getSessionExisteComponenteCamel(): string {
    return (
      sessionStorage.getItem("existe_componente") || "NO DEFINIDO"
    ).toUpperCase();
  }

  public getSessionExisteComponenteSnake(): string {
    return (
      sessionStorage.getItem("existe_componente") || "NO DEFINIDO"
    ).toUpperCase();
  }

  public onSelectGradoIpsfanb(cod: string): void {
    const found = this.grados.find((g) => g.abreviatura === cod);
    if (found) {
      this.homologacionForm.descripcion = found.nombre.toUpperCase();
      this.homologacionForm.abreviatura = found.abreviatura.toUpperCase();
      this.homologacionForm.codIpsfanb = found.abreviatura;
    } else {
      this.homologacionForm.descripcion = "";
      this.homologacionForm.abreviatura = "";
      this.homologacionForm.codIpsfanb = "";
    }
  }

  public abrirModalHomologacion(): void {
    this.filtroBusqueda = "";
    this.filtroComponente = "";
    this.filtroGrado = "";
    this.cancelarEdicionHomologacion();

    const componentFilter = (sessionStorage.getItem("existe_componente") || "")
      .trim()
      .toUpperCase();

    const matchesComponent = (compCode: string, filter: string): boolean => {
      if (!filter) return true;
      if (!compCode) return false;

      const code = compCode.trim().toUpperCase();
      const flt = filter.trim().toUpperCase();

      if (code === flt) return true;

      const isEjCode =
        code === "EJ" || code.includes("EJERCITO") || code.includes("EJÉRCITO");
      const isEjFilter =
        flt === "EJ" || flt.includes("EJERCITO") || flt.includes("EJÉRCITO");
      if (isEjCode && isEjFilter) return true;

      const isArCode = code === "AR" || code.includes("ARMADA");
      const isArFilter = flt === "AR" || flt.includes("ARMADA");
      if (isArCode && isArFilter) return true;

      const isAvCode =
        code === "AV" || code.includes("AVIACION") || code.includes("AVIACIÓN");
      const isAvFilter =
        flt === "AV" || flt.includes("AVIACION") || flt.includes("AVIACIÓN");
      if (isAvCode && isAvFilter) return true;

      const isGnCode =
        code === "GN" || code.includes("GUARDIA") || code.includes("GNB");
      const isGnFilter =
        flt === "GN" || flt.includes("GUARDIA") || flt.includes("GNB");
      if (isGnCode && isGnFilter) return true;

      return false;
    };

    const payload = {
      funcion: environment.funcion.LISTAR_GRADOS,
      parametros: "",
    };

    this.isLoadingData = true;
    this.apiService.post("crud", payload).subscribe({
      next: (data: any) => {
        this.isLoadingData = false;
        let rawData = [];
        if (Array.isArray(data)) rawData = data;
        const list: any[] = [];

        const filtro = obtenerCodigoComponente(componentFilter);
        rawData.forEach((item: any) => {
          const gradesArray = item.Grado;
          if (obtenerCodigoComponente(item.codigo) === filtro) {
            if (Array.isArray(gradesArray)) {
              gradesArray.forEach((g: any) => {
                const cpace = g.cpace ? String(g.cpace).trim() : "";
                if (CODIGOS_GRADOS_EXCLUIDOS.includes(cpace)) {
                  return;
                }

                list.push({
                  id: g.id || g._id || `HML-${Math.random()}`,
                  descripcion: (g.descripcion || g.nombre || "").toUpperCase(),
                  abreviatura:
                    g.codIpsfanb ||
                    g.cod_ipsfanb ||
                    g.codigo ||
                    g.equivalencia ||
                    "",
                  codIpsfanb: g.cpace || "",
                  codComponente:
                    g.homologacion || g.cod_componente || g.codComponente || "",
                  cod_componente:
                    g.homologacion || g.cod_componente || g.codComponente || "",
                });
              });
            }
          }
        });

        if (list.length > 0) {
          this.homologaciones = list;
        } else {
          if (componentFilter) {
            this.homologaciones = this.defaultHomologaciones.filter(
              (h: any) => {
                const compCode = (
                  h.codComponente ||
                  h.cod_componente ||
                  h.codigo ||
                  h.código ||
                  ""
                ).toString();
                return matchesComponent(compCode, componentFilter);
              },
            );
          } else {
            this.homologaciones = [...this.defaultHomologaciones];
          }
        }
        this.filtrarHomologaciones();
      },
      error: (err) => {
        this.isLoadingData = false;
        console.error("Error al cargar grados desde LISTAR_GRADOS:", err);

        let sourceList = [];
        const stored = localStorage.getItem("homologacion_grados");
        if (stored) {
          try {
            sourceList = JSON.parse(stored);
          } catch (e) {
            sourceList = [...this.defaultHomologaciones];
          }
        } else {
          sourceList = [...this.defaultHomologaciones];
        }

        if (componentFilter) {
          this.homologaciones = sourceList.filter((h: any) => {
            const compCode = (
              h.codComponente ||
              h.cod_componente ||
              h.codigo ||
              h.código ||
              ""
            ).toString();
            return matchesComponent(compCode, componentFilter);
          });
        } else {
          this.homologaciones = sourceList;
        }
        this.filtrarHomologaciones();
      },
    });

    this.modalService.open(this.modalHomologacion, {
      centered: true,
      size: "xl",
      windowClass: "pastel-modal modal-homologacion",
    });
  }

  public filtrarHomologaciones(): void {
    this.filteredHomologaciones = [...this.homologaciones];
  }

  public guardarHomologacion(): void {
    let {
      descripcion,
      abreviatura,
      codIpsfanb,
      codComponente,
      cod_componente,
    } = this.homologacionForm;

    const compVal = (codComponente || cod_componente || "").trim();
    codComponente = compVal;
    cod_componente = compVal;

    if (!descripcion || !abreviatura || !codIpsfanb || !compVal) {
      this.utilService.AlertMini(
        "top-end",
        "error",
        "Todos los campos son obligatorios",
        3000,
      );
      return;
    }

    const duplicated = this.homologaciones.find((h) => {
      if (h.id === this.homologacionForm.id) return false;
      const existingCompCode = (h.codComponente || h.cod_componente || "")
        .toString()
        .trim()
        .toUpperCase();
      return existingCompCode === compVal.toUpperCase();
    });

    if (duplicated) {
      this.utilService.AlertMini(
        "top-end",
        "error",
        `El código "${compVal}" ya está registrado en "${duplicated.descripcion}"`,
        4000,
      );
      return;
    }

    if (this.editandoHomologacion) {
      const idx = this.homologaciones.findIndex(
        (h) => h.id === this.homologacionForm.id,
      );
      if (idx !== -1) {
        this.homologaciones[idx] = {
          id: this.homologacionForm.id,
          descripcion: descripcion.toUpperCase().trim(),
          abreviatura: abreviatura.toUpperCase().trim(),
          codIpsfanb: codIpsfanb,
          codComponente: codComponente,
          cod_componente: cod_componente,
        };
        this.utilService.AlertMini(
          "top-end",
          "success",
          "Homologación actualizada con éxito",
          2500,
        );
      }
    } else {
      const nuevoId = `HML-${new Date().getTime()}`;
      const nuevoRegistro = {
        id: nuevoId,
        descripcion: descripcion.toUpperCase().trim(),
        abreviatura: abreviatura.toUpperCase().trim(),
        codIpsfanb: codIpsfanb,
        codComponente: codComponente,
        cod_componente: cod_componente,
      };
      this.homologaciones.unshift(nuevoRegistro);
      this.utilService.AlertMini(
        "top-end",
        "success",
        "Homologación creada con éxito",
        2500,
      );
    }

    localStorage.setItem(
      "homologacion_grados",
      JSON.stringify(this.homologaciones),
    );

    const cmp = obtenerCodigoComponente();

    const body = {
      funcion: "IPSFA_UComponentes",
      parametros: `${cmp},${codIpsfanb},${cod_componente}`,
    };

    this.apiService.post("crud", body).subscribe({
      next: (resp) => {
        this.cancelarEdicionHomologacion();
        console.log("[Homologación] Sincronizado en MongoDB:", resp);
      },
      error: (err) => {
        this.cancelarEdicionHomologacion();
        console.error("[Homologación] Error al sincronizar MongoDB:", err);
      },
    });

    this.filtrarHomologaciones();
  }

  public editarHomologacion(item: any): void {
    this.homologacionForm = { ...item };
    this.editandoHomologacion = true;
  }

  public eliminarHomologacion(item: any): void {
    Swal.fire({
      title: "¿Eliminar Homologación?",
      text: `¿Está seguro de eliminar la homologación de "${item.descripcion}"?`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#598c89",
      cancelButtonColor: "#6c767f",
      confirmButtonText: "Sí, eliminar",
      cancelButtonText: "Cancelar",
      customClass: {
        popup: "rounded-20 shadow-lg border-0 bg-white p-4",
        confirmButton: "btn btn-header-action shadow-none text-white",
        cancelButton: "btn btn-header-action gray shadow-none",
      },
    }).then((result) => {
      if (result.isConfirmed) {
        this.homologaciones = this.homologaciones.filter(
          (h) => h.id !== item.id,
        );
        localStorage.setItem(
          "homologacion_grados",
          JSON.stringify(this.homologaciones),
        );

        this.utilService.AlertMini(
          "top-end",
          "success",
          "Homologación eliminada con éxito",
          2500,
        );
        this.filtrarHomologaciones();

        if (this.homologacionForm.id === item.id) {
          this.cancelarEdicionHomologacion();
        }
      }
    });
  }

  public cancelarEdicionHomologacion(): void {
    this.homologacionForm = {
      id: "",
      descripcion: "",
      abreviatura: "",
      codIpsfanb: "",
      codComponente: "",
      cod_componente: "",
    };
    this.editandoHomologacion = false;
  }

  async listaHomologadaGrados() {
    const componenteFilter = sessionStorage.getItem("existe_componente") || "";

    const payload = {
      funcion: environment.funcion.LISTAR_GRADOS,
      parametros: "",
    };

    this.isLoadingData = true;
    await this.apiService.post("crud", payload).subscribe({
      next: (data: any) => {
        this.isLoadingData = false;
        let rawData = [];
        if (Array.isArray(data)) rawData = data;
        const list: any[] = [];

        const compFiltro = obtenerCodigoComponente(componenteFilter);
        rawData.forEach((item: any) => {
          const gradesArray = item.Grado;
          if (obtenerCodigoComponente(item.codigo) === compFiltro) {
            console.log(gradesArray);
            if (Array.isArray(gradesArray)) {
              this.validacionHomologada = gradesArray.filter((g: any) => {
                const cpace = g.cpace ? String(g.cpace).trim() : "";
                return !CODIGOS_GRADOS_EXCLUIDOS.includes(cpace);
              });
            }
          }
        });
      },
    });
  }
}

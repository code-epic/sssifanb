import {
  Component,
  TemplateRef,
  ViewChild,
  OnInit,
  ElementRef,
} from "@angular/core";
import { ApiService } from "src/app/core/services/api.service";
import { LayoutService } from "src/app/core/services/layout/layout.service";
import { DynamicTableConfig } from "src/app/shared/components/dynamic-table/dynamic-table.component";
import { BaseWorkflowClass } from "src/app/shared/classes/base-workflow.class";
import { NgbModal } from "@ng-bootstrap/ng-bootstrap";
import { UtilService } from "src/app/core/services/util/util.service";
import { FileService } from "src/app/core/services/file.service";
import { ZstdCodec } from "zstd-codec";
import {
  COMPONENTES_MILITARES,
  GRADOS_MILITARES,
} from "src/app/core/models/militar/militar.model";
import { environment } from "src/environments/environment";
import { firstValueFrom } from "rxjs";

@Component({
  selector: "app-prest-fideicomitentes",
  templateUrl: "./fideicomitentes.component.html",
  styleUrls: ["./fideicomitentes.component.scss"],
})
export class FideicomitentesComponent
  extends BaseWorkflowClass
  implements OnInit
{
  public componentes = COMPONENTES_MILITARES;
  public grados = GRADOS_MILITARES;

  public resumenComponentes = [
    {
      sigla: "EJ",
      nombre: "Ejército Bolivariano",
      activos: 1520,
      pendientes: 45,
      rechazados: 12,
      image: "assets/img/componentes/EJ.webp",
      bg: "rgba(89, 140, 137, 0.04)",
      border: "#598c89",
    },
    {
      sigla: "AR",
      nombre: "Armada Bolivariana",
      activos: 840,
      pendientes: 12,
      rechazados: 3,
      image: "assets/img/componentes/AR.webp",
      bg: "rgba(89, 140, 137, 0.04)",
      border: "#598c89",
    },
    {
      sigla: "AV",
      nombre: "Aviación Militar",
      activos: 630,
      pendientes: 18,
      rechazados: 5,
      image: "assets/img/componentes/AV.webp",
      bg: "rgba(89, 140, 137, 0.04)",
      border: "#598c89",
    },
    {
      sigla: "GN",
      nombre: "Guardia Nacional",
      activos: 2100,
      pendientes: 62,
      rechazados: 18,
      image: "assets/img/componentes/GN.webp",
      bg: "rgba(89, 140, 137, 0.04)",
      border: "#598c89",
    },
  ];

  @ViewChild("modalAprobar") modalAprobar!: TemplateRef<any>;
  @ViewChild("modalRechazar") modalRechazar!: TemplateRef<any>;
  @ViewChild("modalCSV") modalCSV!: TemplateRef<any>;
  @ViewChild("modalNuevo") modalNuevo!: TemplateRef<any>;

  public isNewView: boolean = false;
  public pasoActual: number = 1;
  public cargandoArchivos: boolean = false;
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

  public searchCedula: string = "";
  public militarData: any = null;
  public selectedItem: any = null;
  private masterPendingData: any[] = [];

  // Fields for the wizard step 1
  public tipoNominaSeleccionado: string = "";
  public componenteSeleccionado: string = "";
  public fechaRegistro: string = "";
  public mostrarDetalles: boolean = false;

  // Auditoria properties
  public mostrarAuditoria: boolean = false;
  public auditoriaComponente: string = "";

  public abrirAuditoria(comp: any): void {
    this.auditoriaComponente = comp.sigla || comp.nombre;
    this.mostrarAuditoria = true;
  }

  public cerrarAuditoria(): void {
    this.mostrarAuditoria = false;
    this.loadPendingData();
  }

  // --- CONFIG: Tabla Principal (Fideicomitentes) ---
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
    actions: [
      {
        name: "procesar",
        icon: "fa-cogs",
        tooltip: "Procesar",
        buttonClass: "btn-circular btn-success-soft shadow-sm ml-2",
      },
    ],
  };

  public pendingTableData: any[] = [];
  public trackId: string = "";

  private port: MessagePort | null = null;

  constructor(
    protected override apiService: ApiService,
    protected override layoutService: LayoutService,
    private modalService: NgbModal,
    private utilService: UtilService,
    private fileService: FileService,
  ) {
    super(
      apiService,
      layoutService,
      "Principal / Prestaciones: Control de Fideicomitentes",
    );
    this.trackId = this.utilService.GenerarId();
  }

  protected override onInitExtension(): void {
    this.loadMockTabs();
    this.loadPendingData();
    this.initMessagePort();
  }

  private loadMockTabs(): void {
    this.isLoadingData = true;
    setTimeout(() => {
      this.workflowTabs = [
        { id: "PROCESO", nombre: "En Proceso" },
        { id: "APROBADO", nombre: "Aprobados" },
        { id: "RECHAZADO", nombre: "Rechazados" },
      ];
      this.currentTabId = "PROCESO";
      this.isLoadingData = false;
    }, 500);
  }

  public toggleView(): void {
    this.isNewView = !this.isNewView;
    if (!this.isNewView) {
      this.searchCedula = "";
      this.militarData = null;
    }
  }

  public onMailboxSearch(term: string): void {
    if (!term) {
      this.filtrarDatosPorTab();
      return;
    }
    const st = term.toLowerCase();
    const baseList = this.obtenerListaPorTab();
    this.pendingTableData = baseList.filter(
      (item) =>
        (item.id && item.id.toLowerCase().includes(st)) ||
        (item.origen && item.origen.toLowerCase().includes(st)) ||
        (item.componente && item.componente.toLowerCase().includes(st)),
    );
  }

  public onMailboxTabSwitch(tabId: string): void {
    this.onTabSwitch(tabId, () => {
      this.filtrarDatosPorTab();
    });
  }

  private obtenerListaPorTab(): any[] {
    if (!this.currentTabId || this.currentTabId === "PROCESO") {
      return this.masterPendingData.filter((item) => {
        const est = (item.estatus || "PENDIENTE").toUpperCase();
        return (
          est === "PENDIENTE" ||
          est === "EN REVISIÓN" ||
          est === "EN REVISION" ||
          est === "EN PROCESO" ||
          est === "PROCESO"
        );
      });
    }
    if (this.currentTabId === "APROBADO") {
      return this.masterPendingData.filter((item) => {
        const est = (item.estatus || "").toUpperCase();
        return (
          est === "APROBADO" || est === "PROCESADO" || est === "CONCILIADO"
        );
      });
    }
    if (this.currentTabId === "RECHAZADO") {
      return this.masterPendingData.filter((item) => {
        const est = (item.estatus || "").toUpperCase();
        return est === "RECHAZADA" || est === "RECHAZADO" || est === "ERROR";
      });
    }
    return [...this.masterPendingData];
  }

  public filtrarDatosPorTab(): void {
    this.actualizarAccionesTablaPorTab();
    this.pendingTableData = this.obtenerListaPorTab();
  }

  private actualizarAccionesTablaPorTab(): void {
    const esTabCsv =
      this.currentTabId === "APROBADO" || this.currentTabId === "RECHAZADO";

    const acciones = esTabCsv
      ? [
          {
            name: "visualizar_csv",
            icon: "fa-eye",
            tooltip: "Visualizar CSV en Visor Seguro SDC",
            buttonClass: "btn-circular btn-teal-soft shadow-sm mr-2",
          },
          {
            name: "descargar_csv",
            icon: "fa-cloud-download-alt",
            tooltip: "Descargar CSV en Contenedor SDC",
            buttonClass: "btn-circular btn-success-soft shadow-sm",
          },
        ]
      : [
          {
            name: "procesar",
            icon: "fa-cogs",
            tooltip: "Procesar",
            buttonClass: "btn-circular btn-success-soft shadow-sm ml-2",
          },
        ];

    this.pendingTableConfig = {
      ...this.pendingTableConfig,
      hoverActions: !esTabCsv,
      actions: acciones,
    };
  }

  private esRegistroRechazos(item: any): boolean {
    if (!item) return false;
    const tipo = String(item?.tipo || "").toUpperCase();
    const id = String(item?.id || "").toUpperCase();
    const origen = String(item?.origen || "").toLowerCase();
    const est = String(item?.estatus || "").toUpperCase();
    return (
      tipo === "NOTIFICACION_RECHAZOS" ||
      id.startsWith("AUD-") ||
      origen.startsWith("rechazos_") ||
      est === "RECHAZADO" ||
      est === "RECHAZADA"
    );
  }

  public onMailboxRefresh(): void {
    this.loadPendingData();
  }

  public onMailboxSelectAll(checked: boolean): void {
    this.allSelected = checked;
  }

  public loadPendingData(): void {
    this.isLoadingData = true;

    const payload = {
      funcion: environment.funcion.LISTAR_FIDEICOMITENTES,
      parametros: "",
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

        const mappedData = rawData.map((item: any) => {
          const esRechazo = this.esRegistroRechazos(item);
          const estatusNormalizado = esRechazo
            ? "RECHAZADO"
            : item.estatus || "PENDIENTE";

          return {
            ...item,
            estatus: estatusNormalizado,
            idFormat: `
                        <div class="d-flex flex-column align-items-start">
                            <span class="text-dark font-weight-600 mb-1" style="font-size: 0.9rem;">${item.id || "N/A"}</span>
                            <small class="text-muted text-truncate" style="font-size: 0.75rem; max-width: 150px;" title="${item.responsable || "SISTEMA"}">
                                <i class="fas fa-user-shield mr-1 text-primary-teal"></i>${item.responsable || "SISTEMA"}
                            </small>
                        </div>
                    `,
            componenteFormat: this.getComponentBadge(item.componente || "N/A"),
            origenFormat: `<span class="text-dark font-weight-600" style="font-size: 0.9rem;"><i class="fas fa-file-csv ${esRechazo ? "text-danger" : "text-muted"} mr-1"></i>${item.origen || ""}</span>`,
            cantidadFormat: `<span class="text-dark font-weight-600" style="font-size: 0.9rem;">${item.procesados || 0}</span>`,
            fechaFormat: this.formatFechaRelativa(item.fecha),
            estatusFormat: this.getStatusBadge(estatusNormalizado),
          };
        });

        this.masterPendingData = [...mappedData];
        this.filtrarDatosPorTab();
      },
      error: (err) => {
        this.isLoadingData = false;
        console.error("Error al cargar datos:", err);
        this.masterPendingData = [];
        this.pendingTableData = [];
      },
    });
  }

  private formatFechaRelativa(fechaString: string): string {
    if (!fechaString) return "";
    const date = new Date(fechaString);
    if (isNaN(date.getTime())) return fechaString;

    const day = date.getDate().toString().padStart(2, "0");
    const month = (date.getMonth() + 1).toString().padStart(2, "0");
    const year = date.getFullYear();
    const hours = date.getHours().toString().padStart(2, "0");
    const minutes = date.getMinutes().toString().padStart(2, "0");
    const absoluteStr = `${day}/${month}/${year} ${hours}:${minutes}`;

    const diffMs = new Date().getTime() - date.getTime();
    const diffHrs = Math.floor(diffMs / (1000 * 60 * 60));
    const diffMins = Math.floor(diffMs / (1000 * 60));

    let relativeStr = "";
    if (diffHrs > 24) {
      const days = Math.floor(diffHrs / 24);
      relativeStr = `Hace ${days} día${days > 1 ? "s" : ""}`;
    } else if (diffHrs > 0) {
      relativeStr = `Hace ${diffHrs} hora${diffHrs > 1 ? "s" : ""}`;
    } else if (diffMins > 0) {
      relativeStr = `Hace ${diffMins} min${diffMins > 1 ? "s" : ""}`;
    } else {
      relativeStr = "Hace un momento";
    }

    return `
            <div class="d-flex flex-column align-items-center">
                <span class="text-dark font-weight-600 mb-1" style="font-size: 0.9rem;">${absoluteStr}</span>
                <small class="text-muted" style="font-size: 0.75rem;"><i class="fas fa-clock mr-1"></i>${relativeStr}</small>
            </div>
        `;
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
    const ext = file.name.split(".").pop().toLowerCase();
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
        formData.append("identificador", "NOM-Fideicomitentes");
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
    const idRegistro = uploadEventBody?.id || `FIDE-${new Date().getTime()}`;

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
        console.log("[Fideicomitentes] Nómina cargada con  éxito:", resp);
      },
      error: (err) => {
        console.error(
          "[Fideicomitentes] Error al registrar en ccoleccion:",
          err,
        );
        this.utilService.AlertMini(
          "top-end",
          "error",
          "Error al procesar la colección",
          3000,
        );
      },
    });
  }

  public buscarExpediente(): void {
    if (!this.searchCedula) return;
    this.militarData = {
      cedula: this.searchCedula,
      nombres: "GUSTAVO ADOLFO RIVAS TOVAR",
      componente: "GUARDIA NACIONAL BOLIVARIANA",
      grado: "CORONEL",
      situacion: "ACTIVO",
    };
  }

  public mostrarConfirmacionCSV(): void {
    this.modalService.open(this.modalCSV, {
      centered: true,
      size: "md",
      windowClass: "pastel-modal",
    });
  }

  public confirmarCSV(): void {
    this.downloadCSV(this.pendingTableData, "fideicomitentes.csv");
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
      event.actionName === "visualizar_csv" ||
      event.actionName === "descargar_csv"
    ) {
      void this.abrirCsvEnVisorFideicomitente(event.row);
    }
  }

  public onPendingTableRowClick(row: any): void {
    if (this.currentTabId === "APROBADO" || this.currentTabId === "RECHAZADO") {
      void this.abrirCsvEnVisorFideicomitente(row);
    }
  }

  public confirmarAprobacion(): void {
    const itemProcesado = this.selectedItem;
    if (!itemProcesado) {
      this.modalService.dismissAll();
      return;
    }

    const estatusActual = String(itemProcesado.estatus || "PENDIENTE")
      .trim()
      .toUpperCase();

    // Si la nómina ya está EN REVISIÓN, al pulsar Procesar se cierra la auditoría:
    // se consolida y envía el CSV de rechazos (con campo motivo desde err-fideicomitentes)
    // y se cambia el estatus de la nómina de EN REVISIÓN a PROCESADO.
    if (estatusActual === "EN REVISIÓN" || estatusActual === "EN REVISION") {
      this.modalService.dismissAll();
      void this.procesarCierreAuditoriaNomina(itemProcesado);
      return;
    }

    this.isLoadingData = true;
    const netInfo = JSON.parse(sessionStorage.getItem("net_info") || "{}");
    const config = netInfo.config || {};

    const fnx = {
      funcion: "Fnx_ConciliacionFideicomitentes",
      componente: `${this.getComponenteInt(this.selectedItem?.componente)}`,
      abreviado: `${this.selectedItem?.componente}`,
      ruta: `${this.selectedItem?.msj.split("|")[1]}`,
      archivo: `${this.selectedItem?.contenido[0].split("|")[1]}`,
      id_cliente: `${config.clientId}`,
      aplicacion: `sandra.app.ipsfa`,
      trackid: this.trackId, //seguimiento para descargar y la carpeta que se va a crear
    };

    console.log(fnx);
    this.apiService.post("fnx", fnx).subscribe({
      next: (data: any) => {
        console.log(data);
        this.isLoadingData = false;
        this.actualizarEstatusNomina(itemProcesado, "EN REVISIÓN");
      },
      error: (error) => {
        this.isLoadingData = false;
      },
    });

    this.modalService.dismissAll();
  }

  private normalizarCodigoComponente(valor?: string | null): string {
    const v = String(valor || "")
      .trim()
      .toUpperCase();
    if (!v) return "";
    if (v.startsWith("EJ") || v.includes("EJERC") || v.includes("EJÉRC")) {
      return "EJ";
    }
    if (v.startsWith("AR") || v.includes("ARMADA")) {
      return "AR";
    }
    if (v.startsWith("AV") || v.includes("AVIAC")) {
      return "AV";
    }
    if (
      v.startsWith("GN") ||
      v.startsWith("GU") ||
      v.includes("GUARDIA") ||
      v.includes("GNB")
    ) {
      return "GN";
    }
    return v.substring(0, 2);
  }

  private getNombreComponenteMinusculas(codigo: string): string {
    switch (this.normalizarCodigoComponente(codigo)) {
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

  private async consultarRechazosErrPorComponente(
    codigoComponente: string,
  ): Promise<any[]> {
    const comp = this.normalizarCodigoComponente(codigoComponente);
    if (!comp) return [];

    try {
      const data: any = await firstValueFrom(
        this.apiService.post("crud", {
          funcion: environment.funcion.CONSULTAR_RECHAZOS_FIDEICOMITENTES,
          parametros: comp,
        }),
      );
      const todos = this.extraerListaErrFideicomitentes(data);
      return todos.filter((item: any) => {
        if (!item || !(item.cedula || item.linea_base || item.linea)) {
          return false;
        }
        const itemComp = item.componente
          ? this.normalizarCodigoComponente(String(item.componente))
          : comp;
        return !itemComp || itemComp === comp;
      });
    } catch (err) {
      console.error(
        "[Fideicomitentes] Error consultando err-fideicomitentes:",
        err,
      );
      return [];
    }
  }

  private construirCsvRechazosConMotivo(lista: any[]): string {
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

    const rows = lista.map((item: any) => {
      const lineaBase = String(item?.linea_base || item?.linea || "").trim();
      const delimiter = lineaBase.includes(";") ? ";" : ",";
      const cols = lineaBase ? lineaBase.split(delimiter) : [];

      return [
        item?.cedula || (cols[0] || "").trim(),
        (cols[1] || "").trim(),
        (cols[2] || "").trim(),
        (cols[3] || "").trim(),
        (cols[4] || "").trim(),
        (cols[5] || "").trim(),
        (cols[6] || "").trim(),
        (cols[7] || "").trim(),
        (cols[8] || "").trim(),
        item?.motivo || "",
      ]
        .map(escapar)
        .join(separator);
    });

    return headers.join(separator) + "\n" + rows.join("\n");
  }

  private async subirArchivoRechazosZstd(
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
          error: () => resolve(null),
        });
      });
    } catch {
      return null;
    }
  }

  private async procesarCierreAuditoriaNomina(itemNomina: any): Promise<void> {
    this.isLoadingData = true;
    const codigoComponente = String(itemNomina?.componente || "")
      .trim()
      .toUpperCase();
    const fechaCierre = new Date().toISOString();
    const fechaTag = fechaCierre.split("T")[0].replace(/-/g, "");
    const loteAuditoriaId = `AUD-${codigoComponente}-${fechaTag}-${new Date().getTime()}`;
    const nombreCsv = `rechazos_${codigoComponente}_${fechaTag}.csv`;
    const nombreZst = `${nombreCsv}.zst`;

    try {
      const rechazos = await this.consultarRechazosErrPorComponente(
        codigoComponente,
      );
      const pendientesNotificar = rechazos.filter(
        (r: any) =>
          String(r?.estado_envio || "")
            .trim()
            .toUpperCase() !== "NOTIFICADO",
      );
      const listaAEnviar =
        pendientesNotificar.length > 0 ? pendientesNotificar : rechazos;

      if (listaAEnviar.length > 0) {
        const csvContenido = this.construirCsvRechazosConMotivo(listaAEnviar);
        const uploadBody = await this.subirArchivoRechazosZstd(
          csvContenido,
          nombreZst,
        );

        for (const item of listaAEnviar) {
          const idDoc =
            item.id ||
            `REC-${codigoComponente}-${item.cedula}-${new Date().getTime()}`;
          const docActualizado = {
            ...item,
            id: idDoc,
            status: "RECHAZADO",
            estado_envio: "NOTIFICADO",
            lote_auditoria_id: item.lote_auditoria_id || loteAuditoriaId,
            fecha_notificacion: item.fecha_notificacion || fechaCierre,
            leido_componente: false,
            archivo_respaldo: nombreZst,
          };
          delete docActualizado._id;

          await firstValueFrom(
            this.apiService.post("ccoleccion", {
              coleccion: "err-fideicomitentes",
              objeto: docActualizado,
              donde: `{\"id\":\"${idDoc}\"}`,
              driver: "MGDBA",
              upsert: true,
            }),
          );
        }

        const yaExisteLote = this.masterPendingData.some(
          (m: any) =>
            this.esRegistroRechazos(m) &&
            String(m?.componente || "").toUpperCase() === codigoComponente &&
            String(m?.origen || "") === nombreCsv,
        );

        if (!yaExisteLote || pendientesNotificar.length > 0) {
          const rechazosLotePayload = listaAEnviar.map((s: any) => ({
            id: s.id || "",
            cedula: s.cedula || "",
            linea_base: s.linea_base || s.linea || "",
            motivo: s.motivo || "",
            status: "RECHAZADO",
            componente: codigoComponente,
            usuario: s.usuario || itemNomina?.responsable || "PRESTACIONES",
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
            procesados: listaAEnviar.length,
            errores: listaAEnviar.length,
            ok: 0,
            taza: 0,
            responsable: itemNomina?.responsable || "PRESTACIONES",
            fecha: fechaCierre,
            lote_auditoria_id: loteAuditoriaId,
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
      }

      // Actualizar el estatus de la nómina de EN REVISIÓN a PROCESADO
      this.isLoadingData = false;
      this.actualizarEstatusNomina(itemNomina, "PROCESADO");
      this.utilService.AlertMini(
        "top-end",
        "success",
        `Auditoría procesada: nómina pasada a PROCESADO (${codigoComponente})`,
        3000,
      );
    } catch (err) {
      this.isLoadingData = false;
      console.error(
        "[Fideicomitentes] Error al procesar cierre de auditoría:",
        err,
      );
      this.utilService.AlertMini(
        "top-end",
        "error",
        "Error al procesar el cierre de auditoría",
        3000,
      );
    }
  }

  public async abrirCsvEnVisorFideicomitente(row: any): Promise<void> {
    if (!row) return;
    const codigoComponente = this.normalizarCodigoComponente(row?.componente);
    const esRechazo =
      this.currentTabId === "RECHAZADO" || this.esRegistroRechazos(row);

    try {
      if (esRechazo) {
        // Nivel 1: Datos de rechazos almacenados directamente en el lote de file-fideicomitentes
        let listaFinal: any[] =
          Array.isArray(row?.rechazos_lote) && row.rechazos_lote.length > 0
            ? row.rechazos_lote
            : [];

        // Nivel 2: Consultar err-fideicomitentes vía IPSFA_CRechazosFideicomitentes por componente
        if (!listaFinal.length) {
          const rechazos = await this.consultarRechazosErrPorComponente(
            codigoComponente,
          );
          const loteId = String(row?.lote_auditoria_id || row?.id || "").trim();
          const filtrados =
            loteId && loteId.startsWith("AUD-")
              ? rechazos.filter(
                  (r: any) =>
                    String(r?.lote_auditoria_id || "").trim() === loteId,
                )
              : rechazos;
          listaFinal = filtrados.length > 0 ? filtrados : rechazos;
        }

        // Nivel 3: Respaldo desde IPSFA_CRevisionFidecomimites para lotes previos (ej. AUD-AR-...)
        if (!listaFinal.length) {
          const limiteLote = Number(row?.procesados || row?.errores || 0);
          listaFinal = await this.consultarRechazosRevisionStream(
            codigoComponente,
            limiteLote,
          );
        }

        if (!listaFinal.length) {
          this.utilService.AlertMini(
            "top-end",
            "info",
            `No existen rechazos registrados para el componente ${codigoComponente}`,
            3000,
          );
          return;
        }

        const csvContent = this.construirCsvRechazosConMotivo(listaFinal);
        const fechaTag = new Date()
          .toISOString()
          .split("T")[0]
          .replace(/-/g, "");
        const fileName =
          row?.origen && String(row.origen).toLowerCase().endsWith(".csv")
            ? String(row.origen)
            : `rechazos_${codigoComponente}_${fechaTag}.csv`;
        this.utilService.openCsvInContainer(csvContent, fileName);
        this.utilService.AlertMini(
          "top-end",
          "success",
          `${fileName} (${listaFinal.length} rechazo(s)) abierto en Visor Seguro SDC`,
          2500,
        );
        return;
      }

      // Para nóminas en pestaña Aprobados / Procesados: construir CSV del componente desde IPSFA_CTmpComponente
      // excluyendo las cédulas rechazadas en err-fideicomitentes
      const [rechazosComp, filasProcesadas] = await Promise.all([
        this.consultarRechazosErrPorComponente(codigoComponente),
        this.consultarFilasNominaComponente(codigoComponente),
      ]);

      const cedulasRechazadas = new Set(
        rechazosComp
          .map((r: any) => String(r?.cedula || "").trim())
          .filter(Boolean),
      );

      const filasFinales = filasProcesadas.filter(
        (f) => !cedulasRechazadas.has(f.cedula),
      );
      const dataset = filasFinales.length > 0 ? filasFinales : filasProcesadas;

      if (!dataset.length) {
        this.utilService.AlertMini(
          "top-end",
          "info",
          `No existen registros procesados disponibles para el componente ${codigoComponente}`,
          3000,
        );
        return;
      }

      let fileName = String(
        row?.origen || `nomina_procesada_${codigoComponente}.csv`,
      ).trim();
      if (fileName.toLowerCase().endsWith(".zst")) {
        fileName = fileName.slice(0, -4);
      }
      if (!fileName.toLowerCase().endsWith(".csv")) {
        fileName = `${fileName}.csv`;
      }

      this.utilService.downloadCSV(dataset, fileName);
      this.utilService.AlertMini(
        "top-end",
        "success",
        `${fileName} (${dataset.length} registros) abierto en Visor Seguro SDC`,
        2500,
      );
    } catch (err) {
      console.error(
        "[Fideicomitentes] Error al abrir CSV en Visor Seguro SDC:",
        err,
      );
      this.utilService.AlertMini(
        "top-end",
        "error",
        "Error al abrir el archivo CSV en el Visor Seguro SDC",
        3000,
      );
    }
  }

  private async consultarFilasNominaComponente(
    codigoComponente: string,
  ): Promise<Record<string, string>[]> {
    const compParam = this.getNombreComponenteMinusculas(codigoComponente);
    if (!compParam) return [];

    const payload = {
      funcion: environment.funcion.LISTAR_TMP_COMPONENTE,
      parametros: compParam,
    };

    const filas: Record<string, string>[] = [];
    const normFecha = (v: unknown): string => {
      if (v === null || v === undefined || v === "") return "";
      const s = String(v).trim();
      return s.includes("T") ? s.split("T")[0] : s;
    };

    await this.apiService.postStream("crudstream", payload, (element: any) => {
      if (!element) return;
      filas.push({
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
    });

    return filas;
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
        "[Fideicomitentes] Error consultando respaldo desde IPSFA_CRevisionFidecomimites:",
        err,
      );
    }

    if (limite > 0 && acumulados.length > limite) {
      return acumulados.slice(0, limite);
    }
    return acumulados;
  }

  private actualizarEstatusNomina(item: any, nuevoEstatus: string): void {
    if (!item || !item.id) return;

    const objetoActualizado = {
      ...item,
      estatus: nuevoEstatus,
    };
    delete objetoActualizado._id;
    delete objetoActualizado.idFormat;
    delete objetoActualizado.componenteFormat;
    delete objetoActualizado.origenFormat;
    delete objetoActualizado.cantidadFormat;
    delete objetoActualizado.fechaFormat;
    delete objetoActualizado.estatusFormat;

    const body = {
      coleccion: "file-fideicomitentes",
      objeto: objetoActualizado,
      donde: `{\"id\":\"${item.id}\"}`,
      driver: "MGDBA",
      upsert: true,
    };

    this.apiService.post("ccoleccion", body).subscribe({
      next: () => {
        this.loadPendingData();
      },
      error: (err) => {
        console.error(
          "[Fideicomitentes] Error al actualizar estatus en ccoleccion:",
          err,
        );
      },
    });
  }

  private initMessagePort(): void {
    window.addEventListener("message", (event) => {
      const msg = event.data;
      if (event.ports && event.ports.length > 0) {
        this.port = event.ports[0];
        this.port.onmessage = (msgEvent) => this.handlePortMessage(msgEvent);
        console.log("[LotesComponent] Canal MessagePort establecido.");
      }
      if (msg && msg.type === "EXEC_FNX_FINALIZADO") {
        this.notifyCompletion(msg);
      }
    });
  }
  private handlePortMessage(event: MessageEvent) {
    if (event.data && event.data.type === "EXEC_FNX_FINALIZADO") {
      this.notifyCompletion(event.data);
    }
  }

  private notifyCompletion(msg: any) {
    console.log(msg);
    console.log("[finalizando Crash....]");
  }

  public confirmarRechazo(): void {
    if (this.selectedItem) {
      this.actualizarEstatusNomina(this.selectedItem, "RECHAZADA");
    }
    this.modalService.dismissAll();
  }

  public nuevoFideicomitente(): void {
    this.pasoActual = 1;
    this.tipoNominaSeleccionado = "";
    this.componenteSeleccionado = "";
    this.fechaRegistro = "";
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
    alert("Nuevo fideicomitente registrado con éxito.");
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

    this.downloadCSV(dataToExport, "SSS001-ERR.csv");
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
    const cedulaIndex = columns.indexOf("cedula");

    // Identify all date columns
    const dateColumnIndexes: number[] = [];
    columns.forEach((col, idx) => {
      if (this.isDateColumn(col)) {
        dateColumnIndexes.push(idx);
      }
    });

    // First pass: count occurrences of each cedula to find duplicates
    const cedulaOccurrences = new Map<string, number[]>();
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      const cells = this.parseCSVLine(line, delimiter);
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

      const cells = this.parseCSVLine(line, delimiter);
      const cedula =
        cedulaIndex !== -1 && cells[cedulaIndex]
          ? cells[cedulaIndex].trim()
          : "N/A";
      const isDuplicate =
        cedula &&
        cedula !== "N/A" &&
        (cedulaOccurrences.get(cedula)?.length || 0) > 1;
      let hasError = false;

      // Check all identified date columns for this row
      dateColumnIndexes.forEach((colIdx) => {
        const value = cells[colIdx] ? cells[colIdx].trim() : "";
        if (!this.isValidDateDDMMYYYY(value)) {
          hasError = true;
          this.erroresFechas.push({
            linea: i + 1, // Line number (header is line 1, first data is line 2)
            cedula: cedula,
            columna: columns[colIdx],
            valor: value || "[Vacío]",
            detalle: "Formato incorrecto. Se espera DD/MM/YYYY",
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
        this.lineasCorrectas.push(lines[i]);
      }
    }
    this.totalErroresFechas = this.erroresFechas.length;
    this.totalRegistrosCorrectos = this.lineasCorrectas.length;
  }

  private isDateColumn(colName: string): boolean {
    const name = colName.toLowerCase();
    return (
      name.includes("fecha") || name.startsWith("f_") || name.includes("date")
    );
  }

  private isValidDateDDMMYYYY(value: string): boolean {
    if (!value) return false;
    // Check regex format DD/MM/YYYY
    const regex = /^\d{2}\/\d{2}\/\d{4}$/;
    if (!regex.test(value)) return false;

    const parts = value.split("/");
    const day = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10);
    const year = parseInt(parts[2], 10);

    if (month < 1 || month > 12) return false;
    if (day < 1 || day > 31) return false;
    if (year < 1900 || year > 2100) return false;

    const daysInMonth = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    if (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)) {
      daysInMonth[1] = 29;
    }
    return day <= daysInMonth[month - 1];
  }

  private parseCSVLine(line: string, delimiter: string): string[] {
    const result: string[] = [];
    let current = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"') {
        inQuotes = !inQuotes;
      } else if (char === delimiter && !inQuotes) {
        result.push(current.trim());
        current = "";
      } else {
        current += char;
      }
    }
    result.push(current.trim());
    return result;
  }

  private downloadCSV(data: any[], filename: string) {
    if (data.length === 0) return;
    const separator = ";";
    const keys = Object.keys(data[0]);
    const csvContent =
      keys.join(separator) +
      "\n" +
      data
        .map((row) => {
          return keys
            .map((k) => {
              let cell = row[k] === null || row[k] === undefined ? "" : row[k];
              cell = cell.toString().replace(/"/g, '""');
              if (cell.search(/("|,|\n)/g) >= 0) {
                cell = `"${cell}"`;
              }
              return cell;
            })
            .join(separator);
        })
        .join("\n");

    // Adaptación para Sandra Sandbox Bridge
    const csvBase64 = btoa(unescape(encodeURIComponent("\ufeff" + csvContent)));
    const csvDataUri = `data:text/csv;base64,${csvBase64}`;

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
      // Fallback para cuando no corre dentro de Sandra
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

  getComponenteInt(abreviado: string): number {
    switch (abreviado.toUpperCase()) {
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
}

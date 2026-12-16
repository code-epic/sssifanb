import {
  Component,
  TemplateRef,
  ViewChild,
  OnDestroy,
  ChangeDetectorRef,
} from "@angular/core";
import { ApiService } from "src/app/core/services/api.service";
import { LayoutService } from "src/app/core/services/layout/layout.service";
import { UtilService } from "../../../../core/services/util/util.service";
import { DynamicTableConfig } from "src/app/shared/components/dynamic-table/dynamic-table.component";
import { BaseWorkflowClass } from "src/app/shared/classes/base-workflow.class";
import { NgbModal } from "@ng-bootstrap/ng-bootstrap";
import { PrestacionesSharedService } from "src/app/core/services/prestaciones/prestaciones-shared.service";
import { LoginService } from "src/app/core/services/login/login.service";
import { Subscription } from "rxjs";
import { environment } from "src/environments/environment";
import { ActaFiniquitoComponent } from "./pdf/acta-finiquito.component";
import { CartaBancoFiniquitoComponent } from "./pdf/carta-banco-finiquito.component";

export interface IFiniquito {
  usr_modificacion?: string;
  emisor?: string;
  revision?: string;
  observacion?: string;
  cedula_afiliado?: string;
  cedula_beneficiario?: string;
  fecha?: string;
  usr_creacion?: string;
  status_id?: number;
  monto?: number;
  nombres_beneficiario?: string;
  apellidos_beneficiario?: string;
  motivo?: string;
  partida?: string;
  proyecto?: string;
  unidad_ejecutora?: string;
  deuda?: number;
  monto_recuperar?: number;
  intereses?: number;
  f_retiro?: string;
  tipo_id?: number;
  movimiento_id?: number;
  porcentaje?: number;
  tipoan?: number;
  f_creacion?: string;
  f_ult_modificacion?: string;
  observ_ult_modificacion?: string;
  autoriza?: string;
}

export interface IMovimientoFiniquito {
  cedula: string;
  tipo_movimiento: number;
  monto: number;
  monto_digital: number;
  f_contable: string;
  status_id: number;
  motivo_id: number;
  partida_id: number;
  codigo: string;
  transaccion_id: number;
  observaciones: string;
  observ_ult_modificacion: string;
  usr_creacion: string;
  usr_modificacion: string;
  f_creacion: string;
  f_ult_modificacion: string;
}

export interface IHerederoFiniquito {
  cedula: string;
  nombres: string;
  apellidos: string;
  nombreCompleto: string;
  parentescoCodigo: string;
  parentescoLabel: string;
  grupoLegal: "CONYUGE" | "HIJOS" | "PADRES" | "OTROS";
  seleccionado: boolean;
  porcentaje: number;
}

@Component({
  selector: "app-prest-finiquitos",
  templateUrl: "./finiquitos.component.html",
  styleUrls: ["./finiquitos.component.scss"],
})
export class FiniquitosComponent
  extends BaseWorkflowClass
  implements OnDestroy {
  public onMailboxSelectAll(checked: boolean): void {
    this.allSelected = checked;
  }
  @ViewChild("modalAprobar") modalAprobar!: TemplateRef<any>;
  @ViewChild("modalRechazar") modalRechazar!: TemplateRef<any>;
  @ViewChild("modalReversar") modalReversar!: TemplateRef<any>;
  @ViewChild("modalCSV") modalCSV!: TemplateRef<any>;
  @ViewChild("modalSolicitar") modalSolicitar!: TemplateRef<any>;
  @ViewChild("modalDetalle") modalDetalle!: TemplateRef<any>;
  @ViewChild("actaFiniquitoPdf") actaFiniquitoPdf!: ActaFiniquitoComponent;
  @ViewChild("cartaBancoFiniquitoPdf")
  cartaBancoFiniquitoPdf!: CartaBancoFiniquitoComponent;

  public selectedRows: any[] = [];
  private readonly prestacionesCfg = environment.prestaciones;

  public isNewFiniquitoView: boolean = false;
  public searchCedula: string = "";
  private lastSearchedCedula: string = "";
  public militarData: any = null;

  private masterPendingData: any[] = [];
  public isSearching: boolean = false;
  public calculosData: any = null;
  private calculosSub!: Subscription;

  public fechaDesde: string = "";
  public fechaHasta: string = "";

  public filtroComponente: string = "";
  public filtroGrado: string = "";
  public gradosDisponibles: string[] = [];
  private searchQuery: string = "";

  public isTableLoading: boolean = false;

  // Campos para nuevo Finiquito
  public partidaPresupuestaria: string = "01.01.02.01";
  public proyecto: string = "";
  public unidadEjecutora: string = "";
  public motivoFiniquito: string = "RETIRO POR TIEMPO DE SERVICIO";
  public observacion: string = "";
  public montoDeuda: number = 0;
  public montoRecuperar: number = 0;
  public ajusteIntereses: number = 0;
  public fechaRetiro: string = "";

  // Variables para Directiva Final
  public directivaData: any = null;
  public directivaId: number = 0;
  public grado_id: number = 0;
  public directivaDetalle: any = null;
  public isLoadingDirectiva: boolean = false;
  public calculoError: string = "";
  public finiquitoBloqueadoMotivo: string = "";
  public isVerificandoDuplicado: boolean = false;
  private tieneMovimientoFiniquitoActivo: boolean = false;
  private ordenFiniquitoPendienteId: string = "";
  public herederosDistribucion: IHerederoFiniquito[] = [];

  public get militarNombreCompleto(): string {
    if (!this.militarData && !this.selectedMilitar) return "";
    const obj = this.militarData || this.selectedMilitar;
    const db = obj.persona?.datobasico;
    if (db?.nombrecompleto) return db.nombrecompleto;
    return this.formatNombreCompleto(obj);
  }

  public get militarCedula(): string {
    const raw =
      this.militarData?.persona?.datobasico?.cedula ||
      this.militarData?.cedula ||
      this.selectedMilitar?.cedula ||
      this.searchCedula ||
      "";
    return this.formatCedula(raw);
  }

  public get militarGrado(): string {
    const obj = this.militarData || this.selectedMilitar;
    return (
      obj?.grado?.descripcion ||
      obj?.grado?.nombre ||
      obj?.nombre_grado ||
      obj?.grado ||
      ""
    ).trim();
  }

  public get militarComponente(): string {
    const obj = this.militarData || this.selectedMilitar;
    return (
      obj?.componente?.descripcion ||
      obj?.componente?.nombre ||
      obj?.nombre_componente ||
      obj?.componente ||
      ""
    ).trim();
  }

  public get militarFechaIngreso(): string {
    const obj = this.militarData || this.selectedMilitar;
    const raw =
      obj?.fingreso ||
      obj?.fecha_ingreso ||
      this.calculosData?.base?.fecha_ingreso ||
      "";
    return this.formatDateDisplay(raw);
  }

  public get militarFechaUltimoAscenso(): string {
    const obj = this.militarData || this.selectedMilitar;
    const raw =
      obj?.fascenso ||
      obj?.f_ult_ascenso ||
      this.calculosData?.base?.f_ult_ascenso ||
      "";
    return this.formatDateDisplay(raw);
  }

  public get militarTiempoServicio(): string {
    if (this.calculosData?.base?.tiempo_servicio) {
      return String(this.calculosData.base.tiempo_servicio);
    }
    const obj = this.militarData || this.selectedMilitar;
    if (obj?.tiemposervicio) {
      return String(obj.tiemposervicio);
    }
    const fIng = obj?.fingreso || this.calculosData?.base?.fecha_ingreso;
    if (fIng) {
      const fIngIso = typeof fIng === "string" ? fIng.split("T")[0] : "";
      const situacion = obj?.situacion || "ACT";
      const fRet = this.fechaRetiro || this.calculosData?.base?.f_retiro || "";
      const ts = this.utilService.calcularTServicio(fIngIso, fRet, situacion);
      if (ts) return ts;
    }
    return "";
  }

  public get militarAntiguedad(): string {
    if (this.calculosData?.base?.antiguedad) {
      return String(this.calculosData.base.antiguedad);
    }
    const obj = this.militarData || this.selectedMilitar;
    if (obj?.antiguedad) {
      return String(obj.antiguedad);
    }
    const fAsc =
      obj?.fascenso ||
      obj?.f_ult_ascenso ||
      this.calculosData?.base?.f_ult_ascenso;
    if (fAsc) {
      const fAscIso = typeof fAsc === "string" ? fAsc.split("T")[0] : "";
      const situacion = obj?.situacion || "ACT";
      const fRet = this.fechaRetiro || this.calculosData?.base?.f_retiro || "";
      const ant = this.utilService.calcularTServicio(fAscIso, fRet, situacion);
      if (ant) return ant;
    }
    return this.militarTiempoServicio;
  }

  private formatDateDisplay(val: any): string {
    if (!val) return "";
    if (typeof val === "object" && val.$date) val = val.$date;
    if (typeof val === "string") {
      const s = val.split("T")[0];
      const parts = s.split("-");
      if (parts.length === 3) {
        return `${parts[2]}/${parts[1]}/${parts[0]}`;
      }
      if (s.includes("/")) return s;
    }
    const d = new Date(val);
    if (!isNaN(d.getTime())) {
      const dd = String(d.getUTCDate()).padStart(2, "0");
      const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
      const yyyy = d.getUTCFullYear();
      return `${dd}/${mm}/${yyyy}`;
    }
    return String(val);
  }

  public get totalAsignacionAntiguedad(): number {
    return Number(this.calculosData?.base?.asignacion_antiguedad || 0);
  }

  public get totalDepositadoBanco(): number {
    return Number(
      this.calculosData?.base?.depositado_en_banco ||
      this.calculosData?.base?.deposito_banco ||
      0,
    );
  }

  public get totalEmbargos(): number {
    return Number(
      this.calculosData?.movimientos?.embargo ??
      this.calculosData?.base?.total_embargo ??
      this.calculosData?.movimientos?.embargos ??
      0,
    );
  }

  public activeModalTab: string = "finiquito";

  public selectModalTab(tab: string): void {
    this.activeModalTab = tab;
  }

  public get totalAnticipos(): number {
    return Number(
      this.calculosData?.movimientos?.anticipo ??
      this.calculosData?.base?.anticipos ??
      0,
    );
  }

  public get diasAdicionales(): number {
    return Number(
      this.calculosData?.movimientos?.deposito_de_dias_adicionales ??
      this.calculosData?.base?.dias_adicionales ??
      this.calculosData?.dias_adicionales ??
      0,
    );
  }

  public get depositoGarantias(): number {
    return Number(
      this.calculosData?.movimientos?.deposito_de_garantias ??
      this.calculosData?.base?.garantias ??
      this.calculosData?.garantias ??
      0,
    );
  }

  public get comisionServicios(): number {
    return Number(
      this.calculosData?.movimientos?.comision_servicio ??
      this.calculosData?.movimientos?.comision_servicios ??
      this.calculosData?.base?.comision_servicios ??
      0,
    );
  }

  public get montoCausaMuerte(): number {
    return Number(
      this.calculosData?.movimientos?.asignacion_causa ??
      this.calculosData?.base?.asignacion_causa ??
      0,
    );
  }

  public get totalBanco(): number {
    return Number(
      this.calculosData?.base?.total_banco ??
      this.calculosData?.base?.deposito_banco ??
      this.totalDepositadoBanco ??
      0,
    );
  }

  public get montoDiferencia(): number {
    const diffKernel = this.calculosData?.base?.diferencia_asignacion;
    if (diffKernel !== undefined && diffKernel !== null) {
      const val = Number(diffKernel);
      return val > 0 ? val : 0;
    }
    const diff = this.totalAsignacionAntiguedad - this.totalDepositadoBanco;
    return diff > 0 ? diff : 0;
  }

  public get montoNetoLiquidado(): number {
    // Base depositada + diferencia A.A. + conceptos a favor - anticipos y deducciones.
    const haberes =
      this.totalDepositadoBanco +
      this.montoDiferencia +
      this.depositoGarantias +
      this.comisionServicios +
      this.diasAdicionales +
      this.montoCausaMuerte +
      (Number(this.ajusteIntereses) || 0);
    const deducciones =
      this.totalAnticipos +
      this.totalEmbargos +
      (Number(this.montoDeuda) || 0) +
      (Number(this.montoRecuperar) || 0);
    const neto = haberes - deducciones;
    return neto > 0 ? Number(neto.toFixed(2)) : 0;
  }

  // --- CONFIG: Tabla Principal (Finiquitos Pendientes) ---
  public pendingTableConfig: DynamicTableConfig = {
    selectable: true,
    rowClickable: true,
    showPagination: true,
    pageSize: 10,
    hoverActions: true,
    tableClass: "mailbox-table w-100 mb-0",
    containerClass: "p-0 border-0 shadow-none",
    columns: [
      {
        key: "cedulaFormat",
        header: "Cédula",
        type: "html",
        align: "left",
        cssClass: "px-4 py-3 align-middle text-nowrap",
      },
      {
        key: "nombre",
        header: "Nombres y Apellidos",
        type: "text",
        align: "left",
        cssClass: "font-weight-600 align-middle text-dark",
      },
      {
        key: "gradoFormat",
        header: "Grado",
        type: "html",
        align: "center",
        cssClass: "align-middle",
      },
      {
        key: "componenteFormat",
        header: "Comp.",
        type: "html",
        align: "center",
        cssClass: "align-middle",
      },
      {
        key: "montoFormat",
        header: "Monto Liquidado (Bs)",
        type: "html",
        align: "right",
        cssClass: "align-middle pr-4",
      },
      {
        key: "fecha",
        header: "Fecha Finiquito",
        type: "text",
        align: "center",
        cssClass: "text-muted align-middle",
      },
      {
        key: "motivo",
        header: "Motivo / Concepto",
        type: "text",
        align: "left",
        cssClass: "align-middle text-muted",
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
        name: "aprobar",
        icon: "fa-check",
        tooltip: "Aprobar Finiquito",
        buttonClass: "btn-circular btn-success-soft shadow-sm ml-2",
      },
      {
        name: "rechazar",
        icon: "fa-times",
        tooltip: "Rechazar Finiquito",
        buttonClass: "btn-circular btn-danger-soft shadow-sm ml-2",
      },
    ],
  };

  public pendingTableData: any[] = [];

  // --- CONFIG: Tabla Histórico ---
  public historyTableConfig: DynamicTableConfig = {
    selectable: false,
    rowClickable: true,
    showPagination: true,
    pageSize: 5,
    hoverActions: false,
    tableClass: "w-100 mb-0",
    containerClass: "p-0 border-0 shadow-none rounded-20",
    columns: [
      {
        key: "idSolicitud",
        header: "# Finiquito",
        type: "text",
        align: "center",
        width: "14%",
        cssClass: "font-weight-bold text-muted text-nowrap",
      },
      {
        key: "fechaFormat",
        header: "Fecha",
        type: "text",
        align: "center",
        width: "14%",
        cssClass: "text-nowrap",
      },
      {
        key: "motivo",
        header: "Motivo",
        type: "text",
        align: "left",
        width: "32%",
      },
      {
        key: "montoFormat",
        header: "Monto Total (Bs.)",
        type: "html",
        align: "right",
        width: "18%",
        cssClass: "font-weight-bold text-dark pr-4 text-nowrap",
      },
      {
        key: "estatusFormat",
        header: "Estatus",
        type: "html",
        align: "center",
        width: "14%",
        cssClass: "text-nowrap",
      },
    ],
    actions: [
      {
        name: "ver",
        icon: "fa-eye",
        tooltip: "Ver Detalle del Finiquito",
        buttonClass: "btn-circular btn-info-soft shadow-sm",
      },
    ],
  };

  public historyTableData: any[] = [];
  public selectedMilitar: any = null;

  public isProcessingAction: boolean = false;
  public motivoRechazoSelect: string = "Recaudos Incompletos";
  public observacionRechazo: string = "";
  public motivoReversadoSelect: string = "Error en Cálculo o Monto Aprobado";
  public observacionReversado: string = "";

  constructor(
    protected override apiService: ApiService,
    protected override layoutService: LayoutService,
    private modalService: NgbModal,
    private prestacionesService: PrestacionesSharedService,
    private loginService: LoginService,
    private cdr: ChangeDetectorRef,
    private utilService: UtilService,
  ) {
    super(apiService, layoutService, "Principal / Prestaciones: Finiquitos");
  }

  protected override onInitExtension(): void {
    const today = new Date();
    this.fechaDesde = `${today.getFullYear()}-01-01 00:00:00`;
    this.fechaHasta = `${today.getFullYear() + 1}-01-01 00:00:00`;

    this.loadMockTabs();
    this.loadPendingData();

    this.calculosSub = this.prestacionesService.calculos$.subscribe(
      (calcResult) => {
        if (calcResult) {
          this.calculosData = calcResult;
          this.calculoError = "";
          this.actualizarBloqueoFiniquito();
          this.cdr.markForCheck();
        }
      },
    );
  }

  ngOnDestroy(): void {
    if (this.calculosSub) {
      this.calculosSub.unsubscribe();
    }
  }

  private loadMockTabs(): void {
    this.isLoadingData = true;
    setTimeout(() => {
      this.workflowTabs = [
        { id: "101", nombre: "Pendientes" },
        { id: "100", nombre: "Procesados" },
        { id: "102", nombre: "Rechazados" },
        { id: "103", nombre: "Reversados" },
      ];
      this.currentTabId = "101";
      this.isLoadingData = false;
    }, 500);
  }

  public toggleView(): void {
    this.isNewFiniquitoView = !this.isNewFiniquitoView;
    this.selectedMilitar = null;
    if (!this.isNewFiniquitoView) {
      this.searchCedula = "";
      this.lastSearchedCedula = "";
      this.militarData = null;
      this.calculosData = null;
      this.historyTableData = [];
      this.directivaData = null;
      this.directivaId = 0;
      this.grado_id = 0;
      this.directivaDetalle = null;
      this.fechaRetiro = "";
      this.montoDeuda = 0;
      this.montoRecuperar = 0;
      this.ajusteIntereses = 0;
      this.observacion = "";
      this.partidaPresupuestaria = "01.01.02.01";
      this.motivoFiniquito = "RETIRO POR TIEMPO DE SERVICIO";
      this.proyecto = "";
      this.unidadEjecutora = "";
      this.calculoError = "";
      this.finiquitoBloqueadoMotivo = "";
      this.isVerificandoDuplicado = false;
      this.tieneMovimientoFiniquitoActivo = false;
      this.ordenFiniquitoPendienteId = "";
      this.herederosDistribucion = [];
      this.isProcessingAction = false;
    }
  }

  public formatCedula(cedula: any): string {
    if (!cedula) return "";
    const str = String(cedula).trim();
    const match = str.match(/^([VvEeJjGgP-]+)?\s*(\d+)$/);
    if (match) {
      const prefix = match[1] ? match[1].toUpperCase() + "-" : "";
      const num = Number(match[2]);
      return prefix + num.toLocaleString("de-DE");
    }
    const cleanNum = str.replace(/\D/g, "");
    if (cleanNum) {
      return Number(cleanNum).toLocaleString("de-DE");
    }
    return str;
  }

  public formatNombreCompleto(item: any): string {
    if (!item) return "";
    const nomBen = (item.nombres_beneficiario || item.nombres || "").trim();
    const apeBen = (item.apellidos_beneficiario || item.apellidos || "").trim();

    if (!nomBen && !apeBen) return "";
    if (!apeBen) return nomBen;
    if (!nomBen) return apeBen;

    if (nomBen.toUpperCase().includes(apeBen.toUpperCase())) {
      return nomBen;
    }

    return `${nomBen} ${apeBen}`;
  }

  public loadPendingData(): void {
    const statusId = this.currentTabId || "101";

    if (statusId === "102" || statusId === "103") {
      this.pendingTableConfig.columns = [
        {
          key: "cedulaFormat",
          header: "Cédula",
          type: "html",
          align: "left",
          cssClass: "px-4 py-3 align-middle text-nowrap",
        },
        {
          key: "nombre",
          header: "Nombres y Apellidos",
          type: "text",
          align: "left",
          cssClass: "font-weight-600 align-middle text-dark",
        },
        {
          key: "gradoFormat",
          header: "Grado",
          type: "html",
          align: "center",
          cssClass: "align-middle",
        },
        {
          key: "componenteFormat",
          header: "Comp.",
          type: "html",
          align: "center",
          cssClass: "align-middle",
        },
        {
          key: "observacionFormat",
          header: "Motivo / Observación",
          type: "html",
          align: "left",
          cssClass: "align-middle",
        },
        {
          key: "montoFormat",
          header: "Monto Liquidado (Bs)",
          type: "html",
          align: "right",
          cssClass: "align-middle pr-4",
        },
        {
          key: "fecha",
          header: "Fecha Solicitud",
          type: "text",
          align: "center",
          cssClass: "text-muted align-middle",
        },
      ];
    } else {
      this.pendingTableConfig.columns = [
        {
          key: "cedulaFormat",
          header: "Cédula",
          type: "html",
          align: "left",
          cssClass: "px-4 py-3 align-middle text-nowrap",
        },
        {
          key: "nombre",
          header: "Nombres y Apellidos",
          type: "text",
          align: "left",
          cssClass: "font-weight-600 align-middle text-dark",
        },
        {
          key: "gradoFormat",
          header: "Grado",
          type: "html",
          align: "center",
          cssClass: "align-middle",
        },
        {
          key: "componenteFormat",
          header: "Comp.",
          type: "html",
          align: "center",
          cssClass: "align-middle",
        },
        {
          key: "montoFormat",
          header: "Monto Liquidado (Bs)",
          type: "html",
          align: "right",
          cssClass: "align-middle pr-4",
        },
        {
          key: "fecha",
          header: "Fecha Solicitud",
          type: "text",
          align: "center",
          cssClass: "text-muted align-middle",
        },
        {
          key: "motivo",
          header: "Motivo / Concepto",
          type: "text",
          align: "left",
          cssClass: "align-middle text-muted",
        },
        {
          key: "estatusFormat",
          header: "Estatus",
          type: "html",
          align: "center",
          cssClass: "align-middle",
        },
      ];
    }

    if (statusId === "101") {
      this.pendingTableConfig.actions = [
        {
          name: "aprobar",
          icon: "fa-check",
          tooltip: "Aprobar Finiquito",
          buttonClass: "btn-circular btn-success-soft shadow-sm ml-2",
        },
        {
          name: "rechazar",
          icon: "fa-times",
          tooltip: "Rechazar Finiquito",
          buttonClass: "btn-circular btn-danger-soft shadow-sm ml-2",
        },
      ];
    } else if (statusId === "100") {
      this.pendingTableConfig.actions = [
        {
          name: "actaFiniquito",
          icon: "fa-file-contract",
          tooltip: "Planilla / Acta de Finiquito (PDF)",
          buttonClass: "btn-circular btn-primary-soft shadow-sm ml-2",
        },
        {
          name: "cartaBanco",
          icon: "fa-file-pdf",
          tooltip: "Carta a Banco (PDF)",
          buttonClass: "btn-circular btn-info-soft shadow-sm ml-2",
        },
        {
          name: "reversar",
          icon: "fa-history",
          tooltip: "Reversar Finiquito",
          buttonClass: "btn-circular btn-warning-soft shadow-sm ml-2",
        },
      ];
    } else {
      this.pendingTableConfig.actions = [];
    }

    this.selectedRows = [];

    const fDesde = this.fechaDesde
      ? this.fechaDesde.includes(" ")
        ? this.fechaDesde
        : `${this.fechaDesde} 00:00:00`
      : `${new Date().getFullYear()}-01-01 00:00:00`;
    const fHasta = this.fechaHasta
      ? this.fechaHasta.includes(" ")
        ? this.fechaHasta
        : `${this.fechaHasta} 23:59:59`
      : `${new Date().getFullYear() + 1}-01-01 23:59:59`;

    const payload = {
      funcion: environment.funcion.CONSULTAR_ORDENES,
      parametros: `${statusId},${fDesde},${fHasta}`,
    };

    this.isTableLoading = true;

    this.apiService.post("crud", payload).subscribe({
      next: (data: any) => {
        if (data.Cuerpo && data.Cuerpo.length > 0) {
          const rawData = data.Cuerpo.filter(
            (item: any) =>
              item.movimiento_id === undefined ||
              item.movimiento_id === null ||
              this.prestacionesCfg.finiquitoMovimientoIdsPermitidos.includes(
                Number(item.movimiento_id),
              ),
          );

          const mappedData = rawData.map((item: any) => {
            let fechaStr = item.fecha;
            if (fechaStr) {
              const d = new Date(fechaStr);
              fechaStr = isNaN(d.getTime())
                ? fechaStr
                : `${String(d.getDate()).padStart(2, "0")} ${d
                  .toLocaleString("es-ES", { month: "short" })
                  .replace(".", "")} ${d.getFullYear()}`;
            }

            const obsTexto =
              statusId === "102" || statusId === "103"
                ? (
                  item.observ_ult_modificacion ||
                  item.observacion ||
                  item.motivo ||
                  item.descripcion_anticipo ||
                  ""
                ).trim() || "N/A"
                : (
                  item.observacion ||
                  item.observ_ult_modificacion ||
                  item.motivo ||
                  item.descripcion_anticipo ||
                  ""
                ).trim() || "N/A";
            const cedulaAfiliadoVal =
              item.cedula_afiliado || item.cedula || "";
            const cedulaVal = item.cedula_beneficiario || item.cedula || "";
            const estatusVal =
              item.nombre_anticipo ||
              String(item.estatus_orden || "PENDIENTE");

            return {
              ...item,
              cedula_afiliado: cedulaAfiliadoVal,
              cedula: cedulaVal,
              nombre: this.formatNombreCompleto(item),
              grado: (item.nombre_grado || "").trim(),
              componente: (
                item.nombre_componente ||
                item.codigo_componente ||
                ""
              ).trim(),
              componenteCodigo: this.normalizarCodigoComponente(
                item.codigo_componente || item.nombre_componente || "",
              ),
              motivo:
                item.motivo || item.observacion || "FINIQUITO DE PRESTACIONES",
              montoBs: item.monto ? parseFloat(item.monto) : 0,
              fecha: fechaStr,
              estatus: estatusVal,

              cedulaFormat: `<span class="badge badge-pill bg-light text-muted border border-secondary shadow-sm font-weight-bold px-2 py-1">${this.formatCedula(cedulaVal)}</span>`,
              gradoFormat: `<span style="color: #64748b; font-weight: 500;">${item.nombre_grado || ""}</span>`,
              componenteFormat: this.getComponentBadge(
                item.nombre_componente || item.codigo_componente || "",
              ),
              observacionFormat: `<span class="badge badge-pill bg-light text-muted border font-weight-500 text-wrap text-left py-1 px-2" style="font-size: 0.8rem; max-width: 220px; line-height: 1.3;">${obsTexto}</span>`,
              montoFormat: `<span class="font-weight-bold" style="color: #0f172a; font-size: 1.05rem;">${(item.monto ? parseFloat(item.monto) : 0).toLocaleString("es-VE")}</span>`,
              estatusFormat: this.getStatusBadge(estatusVal),
            };
          });

          this.masterPendingData = [...mappedData];
          const gradosSet = new Set(
            this.masterPendingData
              .map((item) => (item.grado || "").trim())
              .filter((g) => g),
          );
          this.gradosDisponibles = Array.from(gradosSet).sort();
          if (
            this.filtroGrado &&
            !this.gradosDisponibles.includes(this.filtroGrado)
          ) {
            this.filtroGrado = "";
          }
          this.aplicarFiltrosLocales();
        } else {
          this.masterPendingData = [];
          this.gradosDisponibles = [];
          this.pendingTableData = [];
        }
        this.isTableLoading = false;
        this.cdr.detectChanges();
      },
      error: (error) => {
        this.isTableLoading = false;
        this.cdr.detectChanges();
        console.error("Error al consultar finiquitos:", error);
      },
    });
  }

  public buscarMilitar(): void {
    if (!this.searchCedula || this.isSearching) return;

    this.isSearching = true;
    this.lastSearchedCedula = this.searchCedula;
    this.selectedMilitar = null;
    this.militarData = null;
    this.historyTableData = [];
    this.calculosData = null;
    this.directivaData = null;
    this.directivaId = 0;
    this.grado_id = 0;
    this.directivaDetalle = null;
    this.calculoError = "";
    this.finiquitoBloqueadoMotivo = "";
    this.isVerificandoDuplicado = false;
    this.tieneMovimientoFiniquitoActivo = false;
    this.ordenFiniquitoPendienteId = "";
    this.herederosDistribucion = [];

    const cargo = this.loginService.Usuario?.cargo || "";

    this.prestacionesService
      .buscarMilitarPorCedula(this.searchCedula, cargo)
      .subscribe({
        next: (data: any) => {
          try {
            if (data && (!Array.isArray(data) || data.length > 0)) {
              this.militarData = Array.isArray(data) ? data[0] : data;
              if (this.militarData.fingreso) {
                this.militarData.fingreso = this.utilService.formatDate(
                  this.militarData.fingreso,
                );
              }

              this.actualizarBloqueoFiniquito();
              this.cargarHerederosDesdeMilitar();
              this.cargarMovimientos();
              this.verificarOrdenFiniquitoPendiente(this.searchCedula);
              this.getDirectivaID(this.searchCedula);
            } else {
              this.utilService.AlertMini(
                "top-end",
                "warning",
                "No se encontraron resultados para la cédula ingresada.",
                3000,
              );
            }
          } catch (e) {
            console.error("Excepción al buscar militar para finiquito:", e);
          }
          this.isSearching = false;
          this.cdr.markForCheck();
        },
        error: (err) => {
          this.isSearching = false;
          this.utilService.AlertMini(
            "top-end",
            "error",
            "Ocurrió un error al buscar la cédula.",
            3000,
          );
          this.cdr.markForCheck();
        },
      });
  }

  private cargarMovimientos(): void {
    const cedula = String(
      this.militarData?.persona?.datobasico?.cedula ||
      this.militarData?.cedula ||
      this.searchCedula ||
      "",
    )
      .replace(/\D/g, "")
      .trim();
    if (!cedula) {
      this.historyTableData = [];
      return;
    }

    this.prestacionesService
      .consultarMovimientos(cedula, this.prestacionesCfg.finiquitoMovimientoCapital)
      .subscribe({
      next: (movData: any) => {
        if (movData.Cuerpo && movData.Cuerpo.length > 0) {
          this.tieneMovimientoFiniquitoActivo = movData.Cuerpo.some(
            (item: any) => this.esMovimientoFiniquitoActivo(item),
          );
          this.historyTableData = movData.Cuerpo.map(
            (item: any, idx: number) => {
              const fechaFmt =
                this.formatDateDisplay(item.f_contable || item.fecha) || "N/D";
              const montoNum = item.monto ? parseFloat(item.monto) : 0;
              const estatusRaw =
                item.estatus ||
                item.nombre_status ||
                item.status_id ||
                item.nombre_anticipo ||
                "280";
              const motivoTxt =
                item.concepto ||
                item.motivo ||
                item.observaciones ||
                "FINIQUITO DE PRESTACIONES";

              return {
                ...item,
                id_operacion: item.codigo || item.id || idx + 1,
                cedula: item.cedula || cedula,
                cedula_afiliado: item.cedula || cedula,
                nombre: this.militarNombreCompleto || item.nombre || "S/N",
                grado: this.militarGrado || item.grado || "N/D",
                componente: this.militarComponente || item.componente || "FANB",
                fecha: fechaFmt,
                f_retiro:
                  item.f_retiro ||
                  this.directivaData?.f_retiro ||
                  this.calculosData?.base?.f_retiro ||
                  "",
                monto: montoNum,
                montoBs: montoNum,
                observacion:
                  item.observaciones || item.observacion || motivoTxt,
                idSolicitud: `#FIN-${item.id || idx + 1}`,
                fechaFormat: fechaFmt,
                motivo: motivoTxt,
                montoFormat: `<span class="text-dark font-weight-bold">Bs. ${montoNum.toLocaleString("es-VE")}</span>`,
                estatusFormat: this.getStatusBadge(estatusRaw),
                esDesdeHistorico: true,
                esAprobadoHistorico: this.esMovimientoFiniquitoActivo(item),
              };
            },
          );
        } else {
          this.tieneMovimientoFiniquitoActivo = false;
          this.historyTableData = [];
        }
        this.actualizarBloqueoFiniquito();
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error("Error al cargar movimientos de finiquito:", err);
        this.tieneMovimientoFiniquitoActivo = false;
        this.historyTableData = [];
        this.actualizarBloqueoFiniquito();
        this.cdr.detectChanges();
      },
    });
  }

  private esMovimientoFiniquitoActivo(item: any): boolean {
    const estatusRaw = String(
      item?.estatus ||
        item?.nombre_status ||
        item?.status_id ||
        item?.nombre_anticipo ||
        "280",
    )
      .trim()
      .toUpperCase();

    if (
      estatusRaw.includes("REVERSAD") ||
      estatusRaw.includes("RECHAZAD") ||
      estatusRaw.includes("ANULAD") ||
      estatusRaw.includes("INACTIV") ||
      estatusRaw === "102" ||
      estatusRaw === "103" ||
      estatusRaw === "281"
    ) {
      return false;
    }
    return true;
  }

  private obtenerSituacionNormalizada(): string {
    let sitVal =
      this.militarData?.situacion ||
      this.militarData?.persona?.datobasico?.situacion;
    if (typeof sitVal === "object" && sitVal !== null) {
      sitVal = sitVal.abreviatura || sitVal.nombre || "";
    }
    return String(sitVal || "").trim().toUpperCase();
  }

  public get codigoSituacionMilitar(): number {
    return Number(
      this.directivaData?.status_id ??
        this.calculosData?.base?.status_id ??
        this.calculosData?.status_id ??
        this.militarData?.status_id ??
        0,
    );
  }

  private tieneFechaRetiroValida(): boolean {
    const candidatas = [
      this.directivaData?.f_retiro,
      this.calculosData?.base?.f_retiro,
      this.calculosData?.f_retiro,
      this.militarData?.f_retiro,
      this.militarData?.fretiro,
    ];
    for (const val of candidatas) {
      if (!val) continue;
      const iso = String(val).split("T")[0].split(" ")[0].trim();
      if (
        /^\d{4}-\d{2}-\d{2}$/.test(iso) &&
        iso !== "1900-01-01" &&
        iso !== "0001-01-01" &&
        iso !== "0000-00-00"
      ) {
        return true;
      }
    }
    return false;
  }

  public get avisoRetiradoSinFiniquito(): string {
    if (
      !this.militarData ||
      this.isLoadingDirectiva ||
      this.isVerificandoDuplicado ||
      this.finiquitoBloqueadoMotivo
    ) {
      return "";
    }
    const sit = this.obtenerSituacionNormalizada();
    const tieneRetiro = this.tieneFechaRetiroValida();
    if ((sit && sit !== "ACT" && sit !== "ACTIVO") || tieneRetiro) {
      const codigo =
        this.codigoSituacionMilitar ||
        this.prestacionesCfg.estatusBeneficiarioActivo;
      const etiquetaSit = sit && sit !== "ACT" && sit !== "ACTIVO" ? sit : "RETIRO";
      return `Militar en situación ${etiquetaSit} sin finiquito cobrado (código ${codigo}). Habilitado para procesar solicitud de finiquito.`;
    }
    return "";
  }

  public actualizarBloqueoFiniquito(): void {
    const statusBeneficiario = this.codigoSituacionMilitar;
    const sit = this.obtenerSituacionNormalizada();
    const codigoActivo = this.prestacionesCfg.estatusBeneficiarioActivo ?? 201;
    const codigoFiniquito =
      this.prestacionesCfg.estatusBeneficiarioFiniquito ?? 203;

    if (statusBeneficiario === codigoFiniquito) {
      this.finiquitoBloqueadoMotivo =
        `El beneficiario ya posee estatus de Finiquito de Prestaciones (${codigoFiniquito}).`;
      return;
    }

    if (statusBeneficiario > 0 && statusBeneficiario !== codigoActivo) {
      const detalle = `Código ${statusBeneficiario}${sit ? " · " + sit : ""}`;
      this.finiquitoBloqueadoMotivo = `Estatus de beneficiario no habilitado para finiquito (${detalle}). Solo procede para personal con estatus ${codigoActivo} sin finiquito cobrado.`;
      return;
    }

    if (this.tieneMovimientoFiniquitoActivo) {
      this.finiquitoBloqueadoMotivo =
        "El beneficiario ya posee un finiquito aprobado y activo en su histórico.";
      return;
    }

    if (this.ordenFiniquitoPendienteId) {
      this.finiquitoBloqueadoMotivo = `Ya existe una solicitud de finiquito PENDIENTE (#${this.ordenFiniquitoPendienteId}) para esta cédula.`;
      return;
    }

    if ((sit === "ACT" || sit === "ACTIVO") && !this.tieneFechaRetiroValida()) {
      const detalle =
        statusBeneficiario > 0
          ? ` (Código ${statusBeneficiario} · ${sit})`
          : ` (${sit})`;
      this.finiquitoBloqueadoMotivo = `Militar en Situación Activo${detalle}. Solo se permite procesar finiquitos a personal en situación de Retiro o Fallecimiento sin finiquito cobrado.`;
      return;
    }

    this.finiquitoBloqueadoMotivo = "";
  }

  private verificarOrdenFiniquitoPendiente(cedulaRaw: string): void {
    const cedula = String(
      this.militarData?.persona?.datobasico?.cedula ||
        this.militarData?.cedula ||
        cedulaRaw ||
        "",
    )
      .replace(/\D/g, "")
      .trim();

    if (!cedula) {
      this.ordenFiniquitoPendienteId = "";
      this.actualizarBloqueoFiniquito();
      return;
    }

    const hoy = new Date();
    const fDesde = `${hoy.getFullYear()}-01-01 00:00:00`;
    const fHasta = `${hoy.getFullYear() + 1}-01-01 23:59:59`;

    this.isVerificandoDuplicado = true;
    this.apiService
      .post("crud", {
        funcion: environment.funcion.CONSULTAR_ORDENES,
        parametros: `101,${fDesde},${fHasta}`,
      })
      .subscribe({
        next: (data: any) => {
          const lista = Array.isArray(data?.Cuerpo) ? data.Cuerpo : [];
          const pendiente = lista.find((item: any) => {
            const movId =
              item.movimiento_id === undefined || item.movimiento_id === null
                ? this.prestacionesCfg.finiquitoMovimientoCapital
                : Number(item.movimiento_id);
            if (
              !this.prestacionesCfg.finiquitoMovimientoIdsPermitidos.includes(
                movId,
              )
            ) {
              return false;
            }
            const cedItem = String(
              item.cedula_afiliado ||
                item.cedula ||
                item.cedula_beneficiario ||
                "",
            )
              .replace(/\D/g, "")
              .trim();
            return cedItem === cedula;
          });
          this.ordenFiniquitoPendienteId = pendiente
            ? this.getIdOperacion(pendiente) || "PENDIENTE"
            : "";
          this.isVerificandoDuplicado = false;
          this.actualizarBloqueoFiniquito();
          this.cdr.markForCheck();
        },
        error: () => {
          this.isVerificandoDuplicado = false;
          this.cdr.markForCheck();
        },
      });
  }

  public normalizarCodigoComponente(comp: string): string {
    const c = (comp || "").trim().toUpperCase();
    if (!c) return "";
    if (c.includes("EJÉRCITO") || c.includes("EJERCITO") || c.startsWith("EJ")) {
      return "EJ";
    }
    if (c.includes("ARMADA") || c.startsWith("AR")) {
      return "AR";
    }
    if (
      c.includes("AVIACIÓN") ||
      c.includes("AVIACION") ||
      c.startsWith("AV") ||
      c.startsWith("AM")
    ) {
      return "AV";
    }
    if (
      c.includes("GUARDIA") ||
      c.includes("GNB") ||
      c.startsWith("GN") ||
      c.startsWith("GU")
    ) {
      return "GN";
    }
    return c;
  }

  public aplicarFiltrosLocales(): void {
    let filtered = [...this.masterPendingData];

    if (this.filtroComponente) {
      const targetComp = this.normalizarCodigoComponente(this.filtroComponente);
      filtered = filtered.filter(
        (item) =>
          this.normalizarCodigoComponente(
            item.componenteCodigo || item.componente || item.codigo_componente,
          ) === targetComp,
      );
    }

    if (this.filtroGrado) {
      filtered = filtered.filter(
        (item) => (item.grado || "").trim() === this.filtroGrado,
      );
    }

    if (this.searchQuery) {
      const cleanQuery = this.searchQuery.toLowerCase().trim();
      filtered = filtered.filter(
        (item) =>
          (item.cedula &&
            String(item.cedula).toLowerCase().includes(cleanQuery)) ||
          (item.nombre && item.nombre.toLowerCase().includes(cleanQuery)) ||
          (item.componente &&
            item.componente.toLowerCase().includes(cleanQuery)) ||
          (item.grado && item.grado.toLowerCase().includes(cleanQuery)) ||
          (item.motivo && item.motivo.toLowerCase().includes(cleanQuery)),
      );
    }

    this.pendingTableData = filtered;
  }

  public onMailboxSearch(query: string): void {
    this.searchQuery = query || "";
    this.aplicarFiltrosLocales();
  }

  public onMailboxTabSwitch(tabId: string): void {
    this.currentTabId = tabId;
    this.loadPendingData();
  }

  public onMailboxRefresh(): void {
    this.loadPendingData();
  }

  public mostrarConfirmacionCSV(): void {
    this.modalService.open(this.modalCSV, {
      centered: true,
      size: "md",
      windowClass: "pastel-modal",
    });
  }

  public downloadCSV(data: any[], filename: string): void {
    if (!data || data.length === 0) return;

    const separator = ";";
    const headers = [
      "cedula",
      "nombres",
      "apellidos",
      "status_id",
      "cedula_beneficiario",
      "nombres_beneficiario",
      "apellidos_beneficiario",
      "motivo",
      "observacion",
      "observ_ult_modificacion",
      "monto",
      "fecha",
      "partida",
      "proyecto",
      "unidad_ejecutora",
      "deuda",
      "monto_recuperar",
      "intereses",
      "f_retiro",
      "usr_creacion",
      "usr_modificacion",
      "nombre_grado",
      "nombre_componente",
    ];

    const csvContent =
      headers.join(separator) +
      "\n" +
      data
        .map((row) => {
          return headers
            .map((k) => {
              let val = row[k] === null || row[k] === undefined ? "" : row[k];
              val = String(val).replace(/"/g, '""');
              return `"${val}"`;
            })
            .join(separator);
        })
        .join("\n");

    // Adaptación para Sandra Sandbox Bridge (SDC)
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
        URL.revokeObjectURL(url);
      }
    }
  }

  public confirmarCSV(): void {
    const statusName =
      this.workflowTabs.find((t: any) => t.id === this.currentTabId)?.nombre ||
      "Pendientes";
    this.downloadCSV(
      this.pendingTableData,
      `finiquitos_${statusName.toLowerCase().replace(/ /g, "_")}.csv`,
    );
    this.modalService.dismissAll();
  }

  private getIdOperacion(row: any): string {
    return String(
      row?.id_operacion ||
      row?.id ||
      row?.id_orden ||
      row?.oid ||
      row?.id_solicitud ||
      "",
    ).trim();
  }

  /**
   * Sanea texto libre enviado en parametros de Sandra Server para evitar
   * ruptura de CSV (comas/punto y coma) y el falso positivo WAF XSSi104
   * (patrón "document" bloqueado por Sandra model.go:344).
   */
  public sanitizarParametroSandra(texto: string): string {
    return (texto || "")
      .replace(/[,;]/g, " ")
      .replace(/documentaci[oó]n/gi, "recaudos")
      .replace(/documentos/gi, "soportes")
      .replace(/documento/gi, "soporte")
      .replace(/document/gi, "soporte")
      .replace(/\s+/g, " ")
      .trim();
  }

  private actualizarEstatusFiniquito(
    codigo: "100" | "101" | "102" | "103",
    id: string,
    observacion: string = "",
    recargarTabla: boolean = true,
  ): Promise<void> {
    const obs = this.sanitizarParametroSandra(observacion) || "-";
    return new Promise((resolve, reject) => {
      this.apiService
        .post("crud", {
          funcion: environment.funcion.ACTUALIZAR_ORDEN,
          parametros: `${codigo},${obs},${id}`,
        })
        .subscribe({
          next: (res: any) => {
            const msj = String(res?.msj || "");
            if (res?.tipo === 0 || /error|pq:|violates|exception/i.test(msj)) {
              console.error(
                "Error de servidor al actualizar estatus del finiquito:",
                res,
              );
              reject(new Error(msj || "Error al actualizar estatus."));
              return;
            }
            if (recargarTabla) {
              this.loadPendingData();
            }
            resolve();
          },
          error: (err) => {
            console.error("Error al actualizar estatus del finiquito:", err);
            reject(err);
          },
        });
    });
  }

  /**
   * Reversa de forma atómica la orden de finiquito y sus movimientos.
   * IPSFA_RMovimientos usa el tipo_movimiento original (9) para insertar
   * el reverso 18 y actualizar la orden a 103 en una sola sentencia.
   */
  private reversarMovimientoFiniquito(
    id: string,
    observacion: string,
    recargarTabla: boolean = true,
  ): Promise<void> {
    const ordenId = String(id || "").replace(/,/g, "").trim();
    if (!ordenId) {
      return Promise.reject(
        new Error("No se identificó el finiquito a reversar."),
      );
    }

    const obs = this.sanitizarParametroSandra(observacion) || "-";
    const usuario = String(
      this.loginService.Usuario?.usuario ||
        this.loginService.Usuario?.login ||
        "SYSTEM",
    )
      .replace(/,/g, " ")
      .trim();

    return new Promise((resolve, reject) => {
      this.apiService
        .post("crud", {
          funcion: environment.funcion.REVERSAR_MOVIMIENTOS,
          parametros: `${ordenId},${obs},${usuario}`,
        })
        .subscribe({
          next: (res: any) => {
            const msj = String(res?.msj || "");
            if (res?.tipo === 0 || /error|pq:|violates|exception/i.test(msj)) {
              console.error(
                "Error de servidor al reversar finiquito:",
                res,
              );
              reject(new Error(msj || "Error al reversar el finiquito."));
              return;
            }

            const fila = Array.isArray(res?.Cuerpo) ? res.Cuerpo[0] : null;
            if (!fila?.orden_id) {
              reject(
                new Error(
                  "El finiquito no está en estado 100 o no tiene movimientos reversables.",
                ),
              );
              return;
            }

            if (recargarTabla) {
              this.loadPendingData();
            }
            resolve();
          },
          error: (err) => {
            console.error("Error al reversar movimiento de finiquito:", err);
            reject(err);
          },
        });
    });
  }

  public construirMovimientoFiniquito(
    militar: any,
    orderId: string = "",
    tipoMovimiento: number = this.prestacionesCfg.finiquitoMovimientoCapital,
    montoOverride?: number,
    observacionOverride?: string,
  ): IMovimientoFiniquito {
    const now = new Date();
    const fechaDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

    const cedula = String(
      militar?.cedula_afiliado ||
      militar?.cedula_beneficiario ||
      militar?.cedula ||
      "",
    )
      .replace(/\D/g, "")
      .trim();

    const montoBase =
      montoOverride !== undefined
        ? montoOverride
        : Number(militar?.monto ?? militar?.montoBs ?? 0);
    const montoNum = parseFloat(Number(montoBase || 0).toFixed(2));
    const montoDigitalNum = parseFloat(
      Number(
        montoOverride !== undefined
          ? montoOverride
          : (militar?.monto_digital ?? militar?.monto ?? militar?.montoBs ?? 0),
      ).toFixed(2),
    );

    const usuario = String(
      this.loginService.Usuario?.usuario ||
      this.loginService.Usuario?.login ||
      "SYSTEM",
    ).trim();

    const observaciones = String(
      observacionOverride ||
      militar?.observacion ||
      militar?.observaciones ||
      militar?.motivo ||
      "FINIQUITO DE PRESTACIONES",
    ).trim();

    const observUltMod = String(
      observacionOverride ||
      militar?.observ_ult_modificacion ||
      observaciones ||
      "",
    ).trim();

    return {
      cedula: cedula,
      // 9 = FINIQUITO_CAPITAL_BANCO, 10 = AJUSTE_INTERESES, 15 = AJUSTE_DEUDA, 16 = RECUPERACION
      tipo_movimiento: tipoMovimiento,
      monto: isNaN(montoNum) ? 0 : montoNum,
      monto_digital: isNaN(montoDigitalNum) ? 0 : montoDigitalNum,
      f_contable: fechaDate,
      // 280 = MOVIMIENTO ACTIVO en public.status (100 es estado de ORDEN_PAGO).
      status_id: this.prestacionesCfg.estatusMovimientoActivo,
      motivo_id: this.prestacionesCfg.motivoMovimientoDefault,
      partida_id: 0,
      // El vínculo real con la orden es movimiento.codigo = orden_pago.id.
      codigo: String(orderId || militar?.codigo || "").trim(),
      transaccion_id: 0,
      observaciones: observaciones,
      observ_ult_modificacion: observUltMod,
      usr_creacion: String(militar?.usr_creacion || usuario).trim(),
      usr_modificacion: usuario,
      f_creacion: fechaDate,
      f_ult_modificacion: fechaDate,
    };
  }

  /**
   * Genera el desglose contable PACE para el finiquito aprobado.
   * Todos los asientos comparten codigo = orderId para reverso atómico en IPSFA_RMovimientos:
   *  - 9  (→ 18): FINIQUITO_CAPITAL_BANCO (siempre)
   *  - 10 (→ 19): FINIQUITO_AJUSTE_INTERESES (si intereses > 0)
   *  - 15 (→ 23): FINIQUITO_AJUSTE_DEUDA (si deuda > 0)
   *  - 16 (→ 24): FINIQUITO_RECUPERACION (si monto_recuperar > 0)
   */
  public construirDesgloseMovimientosFiniquito(
    militar: any,
    orderId: string = "",
  ): IMovimientoFiniquito[] {
    const movOrden = Number(militar?.movimiento_id);
    const tipoPrincipal =
      this.prestacionesCfg.finiquitoMovimientoIdsPermitidos.includes(movOrden)
        ? movOrden
        : this.prestacionesCfg.finiquitoMovimientoCapital;

    const asientos: IMovimientoFiniquito[] = [
      this.construirMovimientoFiniquito(militar, orderId, tipoPrincipal),
    ];

    const intereses = Number(militar?.intereses || 0);
    if (intereses > 0) {
      asientos.push(
        this.construirMovimientoFiniquito(
          militar,
          orderId,
          this.prestacionesCfg.finiquitoMovimientoIntereses,
          intereses,
          "FINIQUITO AJUSTE INTERESES",
        ),
      );
    }

    const deuda = Number(militar?.deuda || 0);
    if (deuda > 0) {
      asientos.push(
        this.construirMovimientoFiniquito(
          militar,
          orderId,
          this.prestacionesCfg.finiquitoMovimientoDeuda,
          deuda,
          "FINIQUITO AJUSTE DEUDA",
        ),
      );
    }

    const recuperar = Number(militar?.monto_recuperar || 0);
    if (recuperar > 0) {
      asientos.push(
        this.construirMovimientoFiniquito(
          militar,
          orderId,
          this.prestacionesCfg.finiquitoMovimientoRecuperacion,
          recuperar,
          "FINIQUITO RECUPERACION",
        ),
      );
    }

    return asientos;
  }

  private insertarMovimientoIndividual(
    movimientoObj: IMovimientoFiniquito,
  ): Promise<any> {
    return new Promise((resolve, reject) => {
      const payload = {
        funcion: environment.funcion.INSERTAR_MOVIMIENTO,
        valores: JSON.stringify(movimientoObj),
      };

      this.apiService.post("crud", payload).subscribe({
        next: (res: any) => {
          const msj = String(res?.msj || "");
          if (res?.tipo === 0 || /error|pq:|violates|exception/i.test(msj)) {
            console.error(
              "Error de servidor al insertar movimiento de finiquito:",
              res,
            );
            reject(
              new Error(msj || "Error al registrar movimiento de finiquito."),
            );
            return;
          }
          resolve(res);
        },
        error: (err: any) => {
          console.error("Error al insertar movimiento de finiquito:", err);
          reject(err);
        },
      });
    });
  }

  public async insertarMovimientoFiniquito(
    militar: any,
    orderId: string = "",
  ): Promise<any> {
    const asientos = this.construirDesgloseMovimientosFiniquito(
      militar,
      orderId,
    );
    const resultados: any[] = [];
    for (const asiento of asientos) {
      const res = await this.insertarMovimientoIndividual(asiento);
      resultados.push(res);
    }
    return resultados.length === 1 ? resultados[0] : resultados;
  }

  public get usuarioActual(): string {
    return String(
      this.loginService.Usuario?.usuario ||
        this.loginService.Usuario?.login ||
        "SYSTEM",
    ).trim();
  }

  public onTableSelectionChange(rows: any[]): void {
    this.selectedRows = Array.isArray(rows) ? rows : [];
  }

  public onPendingRowClick(row: any): void {
    if (!row) return;
    this.selectedMilitar = row;
    this.modalService.open(this.modalDetalle, {
      centered: true,
      size: "lg",
      windowClass: "pastel-modal",
    });
  }

  public onHistoryRowClick(row: any): void {
    if (!row) return;
    this.selectedMilitar = row;
    this.modalService.open(this.modalDetalle, {
      centered: true,
      size: "lg",
      windowClass: "pastel-modal",
    });
  }

  public onHistoryAction(event: any): void {
    const row = event?.row;
    if (!row) return;
    if (event?.actionName === "ver" || event?.action === "ver") {
      this.onHistoryRowClick(row);
    }
  }

  public formatFechaDetalle(val: any): string {
    if (!val) return "N/A";
    const s = String(val).split("T")[0].trim();
    if (!s || s === "1900-01-01") return "N/A";
    return this.formatDateDisplay(s) || s;
  }

  public async generarActaFiniquito(row?: any): Promise<void> {
    const orden = row || this.selectedMilitar;
    if (!orden) return;
    if (!this.actaFiniquitoPdf) {
      this.utilService.AlertMini(
        "top-end",
        "warning",
        "El generador de Acta de Finiquito aún no está listo.",
        3000,
      );
      return;
    }
    try {
      await this.actaFiniquitoPdf.generarPDFActaFiniquito(orden);
    } catch (err) {
      console.error("Error generando Acta de Finiquito PDF:", err);
      this.utilService.AlertMini(
        "top-end",
        "error",
        "No se pudo generar el Acta de Finiquito en PDF.",
        3500,
      );
    }
  }

  public async generarCartaBancoFiniquito(item?: any): Promise<void> {
    if (!this.cartaBancoFiniquitoPdf) {
      this.utilService.AlertMini(
        "top-end",
        "warning",
        "El generador de Carta a Banco aún no está listo.",
        3000,
      );
      return;
    }
    const lista = item
      ? [item]
      : this.selectedRows.length > 0
        ? [...this.selectedRows]
        : [...(this.pendingTableData || [])];

    if (lista.length === 0) {
      this.utilService.AlertMini(
        "top-end",
        "warning",
        "No hay finiquitos procesados para generar la Carta a Banco.",
        3000,
      );
      return;
    }

    try {
      await this.cartaBancoFiniquitoPdf.generarPDFCartaBancoFiniquitos(lista);
    } catch (err) {
      console.error("Error generando Carta a Banco de Finiquitos:", err);
      this.utilService.AlertMini(
        "top-end",
        "error",
        "No se pudo generar la Carta a Banco en PDF.",
        3500,
      );
    }
  }

  public onPendingTableAction(event: any): void {
    this.selectedMilitar = event.row;
    if (event.actionName === "aprobar") {
      this.modalService.open(this.modalAprobar, {
        centered: true,
        size: "md",
        windowClass: "pastel-modal",
      });
    } else if (event.actionName === "rechazar") {
      this.motivoRechazoSelect = "Recaudos Incompletos";
      this.observacionRechazo = "";
      this.modalService.open(this.modalRechazar, {
        centered: true,
        size: "md",
        windowClass: "pastel-modal",
      });
    } else if (event.actionName === "reversar") {
      this.motivoReversadoSelect = "Error en Cálculo o Monto Aprobado";
      this.observacionReversado = "";
      this.modalService.open(this.modalReversar, {
        centered: true,
        size: "md",
        windowClass: "pastel-modal",
      });
    } else if (event.actionName === "actaFiniquito") {
      this.generarActaFiniquito(event.row);
    } else if (event.actionName === "cartaBanco") {
      this.generarCartaBancoFiniquito(event.row);
    } else if (event.actionName === "ver") {
      this.onPendingRowClick(event.row);
    }
  }

  private actualizarEstatusBeneficiario(
    militar: any,
    statusId: number,
    orderId: string,
    prefijoObs: string = "FINIQUITO APROBADO ORDEN",
    actualizarFechaRetiro: boolean = true,
  ): Promise<void> {
    const cedula = String(
      militar?.cedula_afiliado ||
        militar?.cedula_beneficiario ||
        militar?.cedula ||
        "",
    )
      .replace(/\D/g, "")
      .trim();

    if (!cedula) {
      return Promise.reject(
        new Error("No se encontró la cédula del beneficiario."),
      );
    }

    const rawRetiro = String(militar?.f_retiro || "").split("T")[0].trim();
    const fechaRetiroIso =
      actualizarFechaRetiro &&
      /^\d{4}-\d{2}-\d{2}$/.test(rawRetiro) &&
      rawRetiro !== "1900-01-01"
        ? rawRetiro
        : "1900-01-01";

    const usuario = String(
      this.loginService.Usuario?.usuario ||
        this.loginService.Usuario?.login ||
        "SYSTEM",
    )
      .replace(/[,;]/g, " ")
      .trim();

    const obs = `${prefijoObs} ${String(orderId || "").replace(/[,;]/g, "").trim()}`.trim();

    return new Promise((resolve, reject) => {
      this.apiService
        .post("crud", {
          funcion: environment.funcion.ACTUALIZAR_BENEFICIARIO_ESTATUS,
          parametros: `${statusId},${fechaRetiroIso},${obs},${usuario},${cedula}`,
        })
        .subscribe({
          next: (res: any) => {
            const msj = String(res?.msj || "");
            if (res?.tipo === 0 || /error|pq:|violates|exception/i.test(msj)) {
              console.error(
                "Error de servidor al actualizar estatus del beneficiario:",
                res,
              );
              reject(
                new Error(
                  msj || "Error al actualizar estatus del beneficiario.",
                ),
              );
              return;
            }
            resolve();
          },
          error: (err) => {
            console.error("Error al actualizar estatus del beneficiario:", err);
            reject(err);
          },
        });
    });
  }

  public async confirmarAprobacion(): Promise<void> {
    if (!this.selectedMilitar || this.isProcessingAction) return;
    const militar = this.selectedMilitar;
    const id = this.getIdOperacion(militar);
    if (!id) {
      this.utilService.AlertMini(
        "top-end",
        "warning",
        "No se pudo identificar el finiquito a aprobar.",
        3000,
      );
      return;
    }

    this.isProcessingAction = true;
    let estatusActualizado = false;
    let movimientoInsertado = false;
    try {
      await this.actualizarEstatusFiniquito("100", id, "", false);
      estatusActualizado = true;
      await this.insertarMovimientoFiniquito(militar, id);
      movimientoInsertado = true;

      let advertenciaBeneficiario = "";
      try {
        await this.actualizarEstatusBeneficiario(
          militar,
          this.prestacionesCfg.estatusBeneficiarioFiniquito,
          id,
        );
      } catch (benErr: any) {
        advertenciaBeneficiario =
          benErr?.message ||
          `No se pudo actualizar beneficiario a ${this.prestacionesCfg.estatusBeneficiarioFiniquito}.`;
      }

      this.loadPendingData();
      if (advertenciaBeneficiario) {
        this.utilService.AlertMini(
          "top-end",
          "warning",
          `Finiquito aprobado y movimiento registrado, pero falló cierre de beneficiario (203): ${advertenciaBeneficiario}`,
          5500,
        );
      } else {
        this.utilService.AlertMini(
          "top-end",
          "success",
          "Finiquito aprobado y beneficiario actualizado a estatus 203.",
          2800,
        );
      }
      this.modalService.dismissAll();
    } catch (err: any) {
      let msg = err?.message || "No se pudo aprobar el finiquito.";
      if (estatusActualizado && !movimientoInsertado) {
        try {
          await this.actualizarEstatusFiniquito(
            "101",
            id,
            "ROLLBACK_ERROR_MOVIMIENTO",
            true,
          );
          msg = `Error al registrar el movimiento; la orden fue devuelta a Pendiente. (${msg})`;
        } catch (rbErr) {
          console.error(
            "Error revirtiendo estatus tras fallo de movimiento:",
            rbErr,
          );
          this.loadPendingData();
          msg = `La orden pasó a Procesado pero falló el movimiento y no pudo revertirse automáticamente. (${msg})`;
        }
      }
      this.utilService.AlertMini("top-end", "error", msg, 5000);
    } finally {
      this.isProcessingAction = false;
      this.cdr.markForCheck();
    }
  }

  public async confirmarRechazo(): Promise<void> {
    if (!this.selectedMilitar || this.isProcessingAction) return;
    const id = this.getIdOperacion(this.selectedMilitar);
    if (!id) {
      this.utilService.AlertMini(
        "top-end",
        "warning",
        "No se pudo identificar el finiquito a rechazar.",
        3000,
      );
      return;
    }

    const detalle = (this.observacionRechazo || "").trim();
    const obs = detalle
      ? `${this.motivoRechazoSelect} / ${detalle}`
      : this.motivoRechazoSelect;
    this.isProcessingAction = true;
    try {
      await this.actualizarEstatusFiniquito("102", id, obs);
      this.utilService.AlertMini(
        "top-end",
        "success",
        "Finiquito rechazado.",
        2500,
      );
      this.modalService.dismissAll();
    } catch (err: any) {
      this.utilService.AlertMini(
        "top-end",
        "error",
        err?.message || "No se pudo rechazar el finiquito.",
        4000,
      );
    } finally {
      this.isProcessingAction = false;
      this.cdr.markForCheck();
    }
  }

  public async confirmarReversar(): Promise<void> {
    if (!this.selectedMilitar || this.isProcessingAction) return;
    const militar = this.selectedMilitar;
    const id = this.getIdOperacion(militar);
    if (!id) {
      this.utilService.AlertMini(
        "top-end",
        "warning",
        "No se pudo identificar el finiquito a reversar.",
        3000,
      );
      return;
    }

    const detalle = (this.observacionReversado || "").trim();
    const obs = detalle
      ? `${this.motivoReversadoSelect} / ${detalle}`
      : this.motivoReversadoSelect;
    this.isProcessingAction = true;
    try {
      await this.reversarMovimientoFiniquito(id, obs, false);

      // Restaurar beneficiario a 201 solo si no quedan otras órdenes aprobadas (100) del mismo causante
      const cedCausante = String(
        militar?.cedula_afiliado ||
          militar?.cedula_beneficiario ||
          militar?.cedula ||
          "",
      )
        .replace(/\D/g, "")
        .trim();
      const quedanOtrasAprobadas = this.masterPendingData.some((item) => {
        const otherId = this.getIdOperacion(item);
        if (!otherId || otherId === id) return false;
        const otherCed = String(
          item?.cedula_afiliado ||
            item?.cedula_beneficiario ||
            item?.cedula ||
            "",
        )
          .replace(/\D/g, "")
          .trim();
        return otherCed === cedCausante;
      });

      let advertenciaBeneficiario = "";
      if (cedCausante && !quedanOtrasAprobadas) {
        try {
          await this.actualizarEstatusBeneficiario(
            militar,
            this.prestacionesCfg.estatusBeneficiarioActivo,
            id,
            "REVERSO FINIQUITO ORDEN",
            false,
          );
        } catch (benErr: any) {
          advertenciaBeneficiario =
            benErr?.message ||
            `No se pudo restaurar beneficiario a ${this.prestacionesCfg.estatusBeneficiarioActivo}.`;
        }
      }

      this.loadPendingData();
      if (advertenciaBeneficiario) {
        this.utilService.AlertMini(
          "top-end",
          "warning",
          `Finiquito reversado, pero no se actualizó beneficiario a 201: ${advertenciaBeneficiario}`,
          5000,
        );
      } else {
        this.utilService.AlertMini(
          "top-end",
          "success",
          "Finiquito reversado exitosamente.",
          2500,
        );
      }
      this.modalService.dismissAll();
    } catch (err: any) {
      this.utilService.AlertMini(
        "top-end",
        "error",
        err?.message || "No se pudo reversar el finiquito.",
        4000,
      );
    } finally {
      this.isProcessingAction = false;
      this.cdr.markForCheck();
    }
  }

  public solicitarFiniquito(): void {
    if (this.isLoadingDirectiva) {
      return;
    }
    this.actualizarBloqueoFiniquito();
    if (this.finiquitoBloqueadoMotivo) {
      this.utilService.AlertMini(
        "top-end",
        "warning",
        this.finiquitoBloqueadoMotivo,
        4000,
      );
      return;
    }

    this.activeModalTab = "finiquito";
    this.observacion = "";
    this.montoDeuda = 0;
    this.montoRecuperar = Number(
      this.calculosData?.movimientos?.monto_recuperado_activo ??
      this.calculosData?.base?.monto_recuperar ??
      0,
    );
    this.ajusteIntereses = 0;
    this.proyecto = "";
    this.unidadEjecutora = "";

    const rawRetiro =
      this.calculosData?.base?.f_retiro || this.calculosData?.f_retiro || "";
    if (!this.fechaRetiro && rawRetiro && typeof rawRetiro === "string") {
      const iso = rawRetiro.split("T")[0].trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
        this.fechaRetiro = iso;
      }
    }

    const cedula =
      this.militarData?.persona?.datobasico?.cedula ||
      this.militarData?.cedula ||
      this.selectedMilitar?.cedula ||
      this.searchCedula ||
      "";

    if (cedula && (!this.directivaData || !this.directivaId)) {
      this.getDirectivaID(cedula);
    }

    this.cdr.detectChanges();
    this.modalService.open(this.modalSolicitar, {
      centered: true,
      size: "xl",
      windowClass: "pastel-modal modal-finiquito-wide",
    });
  }

  /**
   * Obtiene la directiva final del usuario según el patrón de identificacion.component.ts:L328
   */
  public getDirectivaID(cedulaParam?: string): void {
    const rawCed = (
      cedulaParam ||
      this.militarCedula ||
      this.searchCedula ||
      ""
    ).toString();
    const cedula = rawCed.replace(/\D/g, "").trim();
    if (!cedula) return;

    this.isLoadingDirectiva = true;
    this.calculoError = "";
    const payload = {
      funcion: environment.funcion.OBTENER_BENEFICIARIO_DIRECTIVA_ID,
      parametros: `${cedula}`,
    };

    this.apiService.post("crud", payload).subscribe({
      next: (data: any) => {
        if (data && data.Cuerpo && data.Cuerpo.length > 0) {
          this.directivaData = data.Cuerpo[0];
          this.directivaId = this.directivaData.directiva_sueldo_id || 1;
          this.grado_id =
            this.directivaData.grado_id ||
            this.militarData?.grado_id ||
            this.militarData?.grado?.id ||
            0;

          console.log(
            "Directiva final obtenida para finiquito:",
            this.directivaData,
          );

          this.actualizarBloqueoFiniquito();
          this.buscarInfoDirectivaCompleta(this.directivaId);

          // Si aún no se han disparado los cálculos de finiquito, iniciarlos
          if (!this.calculosData) {
            this.prestacionesService
              .iniciarCalculosPrestaciones(
                this.directivaId,
                cedula,
                "",
                this.grado_id,
              )
              .subscribe({
                next: (calcRes) =>
                  console.log("Cálculos finiquito iniciados:", calcRes),
                error: (calcErr) => {
                  console.error("Error cálculos finiquito:", calcErr);
                  this.calculoError =
                    "No se pudieron iniciar los cálculos del beneficiario.";
                  this.utilService.AlertMini(
                    "top-end",
                    "error",
                    this.calculoError,
                    4000,
                  );
                  this.cdr.markForCheck();
                },
              });
          }
        } else {
          this.directivaData = null;
          this.actualizarBloqueoFiniquito();
          this.calculoError =
            "No se encontró directiva de sueldo asignada para el beneficiario.";
          this.utilService.AlertMini(
            "top-end",
            "warning",
            this.calculoError,
            4000,
          );
        }
        this.isLoadingDirectiva = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error("Error al obtener directiva del militar:", err);
        this.directivaData = null;
        this.actualizarBloqueoFiniquito();
        this.calculoError =
          "Ocurrió un error al consultar la directiva del beneficiario.";
        this.utilService.AlertMini(
          "top-end",
          "error",
          this.calculoError,
          4000,
        );
        this.isLoadingDirectiva = false;
        this.cdr.detectChanges();
      },
    });
  }

  public buscarInfoDirectivaCompleta(id: number): void {
    const payload = {
      funcion: environment.funcion.LISTAR_DIRECTIVAS,
      parametros: "",
    };
    this.apiService.post("crud", payload).subscribe({
      next: (res: any) => {
        if (res?.Cuerpo && Array.isArray(res.Cuerpo)) {
          this.directivaDetalle =
            res.Cuerpo.find((d: any) => d.id == id || d.codigo == id) || null;
          this.cdr.detectChanges();
        }
      },
      error: () => { },
    });
  }

  public procesarSolicitud(): void {
    this.insertarFiniquito();
  }

  public get finiquitoData(): IFiniquito {
    const now = new Date();
    const fechaDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const timestampStr = `${fechaDate} ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}:${String(now.getSeconds()).padStart(2, "0")}`;

    const cedulaStr =
      this.militarData?.persona?.datobasico?.cedula ||
      this.militarData?.cedula ||
      this.searchCedula ||
      "";
    const nombresStr =
      this.militarData?.persona?.datobasico?.nombres ||
      this.militarData?.nombres ||
      "";
    const apellidosStr =
      this.militarData?.persona?.datobasico?.apellidos ||
      this.militarData?.apellidos ||
      "";
    const usrName = this.loginService.Usuario?.usuario || "SISTEMA";

    const totalMonto = Number(this.montoNetoLiquidado);

    return {
      cedula_beneficiario: cedulaStr,
      cedula_afiliado: cedulaStr,
      nombres_beneficiario: nombresStr,
      apellidos_beneficiario: apellidosStr,
      emisor: "IPSFA",
      revision: usrName,
      autoriza: usrName,
      motivo: this.motivoFiniquito || "FINIQUITO DE PRESTACIONES",
      status_id: 101,
      monto: Number(totalMonto),
      fecha: fechaDate,
      observacion:
        this.observacion || "LIQUIDACIÓN DEFINITIVA DE PRESTACIONES SOCIALES",
      tipo_id: this.prestacionesCfg.tipoOrdenPagoDefault,
      movimiento_id: this.prestacionesCfg.finiquitoMovimientoCapital,
      porcentaje: 100,
      tipoan: 0,
      f_creacion: timestampStr,
      usr_creacion: usrName,
      f_ult_modificacion: timestampStr,
      usr_modificacion: usrName,
      observ_ult_modificacion: "SOLICITUD INICIAL DE FINIQUITO",
      partida: this.partidaPresupuestaria,
      proyecto: this.proyecto,
      unidad_ejecutora: this.unidadEjecutora,
      deuda: Number(this.montoDeuda) || 0,
      monto_recuperar: Number(this.montoRecuperar) || 0,
      intereses: Number(this.ajusteIntereses) || 0,
      f_retiro: this.fechaRetiro || fechaDate,
    };
  }

  public get esCausaMuerte(): boolean {
    return this.motivoFiniquito === "CAUSA DE MUERTE / FALLECIMIENTO";
  }

  public get herederosSeleccionados(): IHerederoFiniquito[] {
    return this.herederosDistribucion.filter(
      (h) => h.seleccionado && Number(h.porcentaje) > 0,
    );
  }

  public get totalPorcentajeHerederos(): number {
    const suma = this.herederosDistribucion
      .filter((h) => h.seleccionado)
      .reduce((acc, h) => acc + (Number(h.porcentaje) || 0), 0);
    return Number(suma.toFixed(2));
  }

  public onMotivoFiniquitoChange(): void {
    if (this.esCausaMuerte && this.herederosDistribucion.length === 0) {
      this.cargarHerederosDesdeMilitar();
    }
  }

  public cargarHerederosDesdeMilitar(): void {
    const familiaresRaw = this.militarData?.familiar;
    if (!Array.isArray(familiaresRaw) || familiaresRaw.length === 0) {
      this.herederosDistribucion = [];
      return;
    }

    const activos = familiaresRaw.filter((f: any) => {
      const beneficioFalse =
        f?.beneficio === false ||
        String(f?.beneficio).toLowerCase() === "false" ||
        f?.beneficio === 0;
      return !beneficioFalse;
    });

    this.herederosDistribucion = activos
      .map((f: any) => {
        const db = f?.persona?.datobasico || f || {};
        const ced = String(db.cedula || "").replace(/\D/g, "").trim();
        const nombres = [
          db.nombreprimero || db.nombres || "",
          db.nombresegundo || "",
        ]
          .join(" ")
          .replace(/\s+/g, " ")
          .trim();
        const apellidos = [
          db.apellidoprimero || db.apellidos || "",
          db.apellidosegundo || "",
        ]
          .join(" ")
          .replace(/\s+/g, " ")
          .trim();
        const nombreCompleto =
          (db.nombrecompleto || `${nombres} ${apellidos}`).trim() || "BENEFICIARIO";

        const rawPar = String(f?.parentesco || "").trim().toUpperCase();
        let grupoLegal: "CONYUGE" | "HIJOS" | "PADRES" | "OTROS" = "OTROS";
        let parentescoLabel = rawPar || "FAMILIAR";

        if (["EA", "CY", "ES", "CO", "CONYUGE", "ESPOSO", "ESPOSA"].includes(rawPar)) {
          grupoLegal = "CONYUGE";
          parentescoLabel = "CÓNYUGE";
        } else if (["HJ", "HIJO", "HIJA"].includes(rawPar)) {
          grupoLegal = "HIJOS";
          parentescoLabel = "HIJO(A)";
        } else if (["PD", "MD", "PA", "MA", "PADRE", "MADRE"].includes(rawPar)) {
          grupoLegal = "PADRES";
          parentescoLabel = rawPar === "MD" || rawPar === "MADRE" ? "MADRE" : "PADRE";
        }

        return {
          cedula: ced,
          nombres: nombres || nombreCompleto,
          apellidos: apellidos,
          nombreCompleto,
          parentescoCodigo: rawPar,
          parentescoLabel,
          grupoLegal,
          seleccionado: Boolean(ced),
          porcentaje: 0,
        } as IHerederoFiniquito;
      })
      .filter((h) => Boolean(h.cedula));

    this.recalcularProrrateoHerederos();
  }

  /**
   * Prorrateo legal conforme al Artículo 43 de la Ley Negro Primero:
   * Cónyuge (60%), Hijos (20%), Padres (20%), con redistribución proporcional
   * automática cuando algún grupo familiar está ausente.
   */
  public recalcularProrrateoHerederos(): void {
    const seleccionados = this.herederosDistribucion.filter((h) => h.seleccionado);
    this.herederosDistribucion.forEach((h) => {
      if (!h.seleccionado) h.porcentaje = 0;
    });
    if (seleccionados.length === 0) return;

    const conyuges = seleccionados.filter((h) => h.grupoLegal === "CONYUGE");
    const hijos = seleccionados.filter((h) => h.grupoLegal === "HIJOS");
    const padres = seleccionados.filter((h) => h.grupoLegal === "PADRES");
    const otros = seleccionados.filter((h) => h.grupoLegal === "OTROS");

    const pesoTotal =
      (conyuges.length > 0 ? 60 : 0) +
      (hijos.length > 0 ? 20 : 0) +
      (padres.length > 0 ? 20 : 0);

    if (pesoTotal > 0) {
      const pctConyuge = conyuges.length > 0 ? (60 / pesoTotal) * 100 : 0;
      const pctHijos = hijos.length > 0 ? (20 / pesoTotal) * 100 : 0;
      const pctPadres = padres.length > 0 ? (20 / pesoTotal) * 100 : 0;

      conyuges.forEach((h) => {
        h.porcentaje = Number((pctConyuge / conyuges.length).toFixed(2));
      });
      hijos.forEach((h) => {
        h.porcentaje = Number((pctHijos / hijos.length).toFixed(2));
      });
      padres.forEach((h) => {
        h.porcentaje = Number((pctPadres / padres.length).toFixed(2));
      });
      otros.forEach((h) => {
        h.porcentaje = 0;
      });
    } else {
      const pctIgual = Number((100 / seleccionados.length).toFixed(2));
      seleccionados.forEach((h) => {
        h.porcentaje = pctIgual;
      });
    }

    // Ajuste de redondeo en el último beneficiario con cuota > 0 para totalizar exactamente 100%
    const activosConCuota = seleccionados.filter((h) => h.porcentaje > 0);
    if (activosConCuota.length > 0) {
      const suma = activosConCuota.reduce((acc, h) => acc + h.porcentaje, 0);
      const diff = Number((100 - suma).toFixed(2));
      if (diff !== 0) {
        const ultimo = activosConCuota[activosConCuota.length - 1];
        ultimo.porcentaje = Number((ultimo.porcentaje + diff).toFixed(2));
      }
    }
  }

  public getMontoHeredero(porcentaje: number): number {
    return Number(
      ((this.montoNetoLiquidado * (Number(porcentaje) || 0)) / 100).toFixed(2),
    );
  }

  private insertarOrdenFiniquitoIndividual(orden: IFiniquito): Promise<any> {
    return new Promise((resolve, reject) => {
      const payload = {
        valores: JSON.stringify(orden),
        funcion: environment.funcion.INSERTAR_ORDEN,
      };

      this.apiService.post("crud", payload).subscribe({
        next: (res: any) => {
          const msj = String(res?.msj || "");
          if (res?.tipo === 0 || /error|pq:|violates|exception/i.test(msj)) {
            reject(
              new Error(msj || "Ocurrió un error al procesar el finiquito."),
            );
            return;
          }
          resolve(res);
        },
        error: (err) => reject(err),
      });
    });
  }

  public async insertarFiniquito(): Promise<void> {
    if (this.isProcessingAction) return;

    if (!this.militarData) {
      this.utilService.AlertMini(
        "top-end",
        "warning",
        "Debe consultar un militar antes de procesar el finiquito.",
        3000,
      );
      return;
    }

    this.actualizarBloqueoFiniquito();
    if (this.finiquitoBloqueadoMotivo) {
      this.utilService.AlertMini(
        "top-end",
        "warning",
        this.finiquitoBloqueadoMotivo,
        4000,
      );
      return;
    }

    if (!this.calculosData) {
      this.utilService.AlertMini(
        "top-end",
        "warning",
        "Los cálculos del beneficiario aún no están disponibles.",
        3000,
      );
      return;
    }

    if (!this.motivoFiniquito || this.motivoFiniquito.trim() === "") {
      this.utilService.AlertMini(
        "top-end",
        "warning",
        "Debe seleccionar un motivo de finiquito.",
        3000,
      );
      return;
    }

    if (
      Number(this.montoDeuda) < 0 ||
      Number(this.montoRecuperar) < 0 ||
      Number(this.ajusteIntereses) < 0
    ) {
      this.utilService.AlertMini(
        "top-end",
        "warning",
        "Los valores de deuda, monto a recuperar e intereses no pueden ser negativos.",
        3500,
      );
      return;
    }

    if (!this.montoNetoLiquidado || this.montoNetoLiquidado <= 0) {
      this.utilService.AlertMini(
        "top-end",
        "warning",
        "El monto neto liquidado debe ser mayor a cero para procesar el finiquito.",
        3500,
      );
      return;
    }

    const ordenesAInsertar: IFiniquito[] = [];
    const baseOrden = this.finiquitoData;

    if (this.esCausaMuerte && this.herederosDistribucion.length > 0) {
      const seleccionados = this.herederosSeleccionados;
      if (seleccionados.length === 0) {
        this.utilService.AlertMini(
          "top-end",
          "warning",
          "Seleccione al menos un heredero legal para distribuir la liquidación por Causa de Muerte.",
          4000,
        );
        return;
      }
      if (Math.abs(this.totalPorcentajeHerederos - 100) > 0.01) {
        this.utilService.AlertMini(
          "top-end",
          "warning",
          `La distribución entre herederos debe sumar exactamente 100% (actual: ${this.totalPorcentajeHerederos}%).`,
          4000,
        );
        return;
      }

      seleccionados.forEach((h) => {
        const factor = h.porcentaje / 100;
        ordenesAInsertar.push({
          ...baseOrden,
          cedula_beneficiario: h.cedula,
          nombres_beneficiario: h.nombres,
          apellidos_beneficiario: h.apellidos,
          porcentaje: Math.round(h.porcentaje),
          monto: this.getMontoHeredero(h.porcentaje),
          deuda: Number(((baseOrden.deuda || 0) * factor).toFixed(2)),
          monto_recuperar: Number(
            ((baseOrden.monto_recuperar || 0) * factor).toFixed(2),
          ),
          intereses: Number(((baseOrden.intereses || 0) * factor).toFixed(2)),
          observacion: `${baseOrden.observacion} [HEREDERO ${h.parentescoLabel} - ${h.porcentaje}%]`,
        });
      });
    } else {
      ordenesAInsertar.push(baseOrden);
    }

    this.isProcessingAction = true;
    try {
      for (const orden of ordenesAInsertar) {
        await this.insertarOrdenFiniquitoIndividual(orden);
      }
      this.modalService.dismissAll();
      this.utilService.AlertMini(
        "top-end",
        "success",
        ordenesAInsertar.length > 1
          ? `Finiquito prorrateado en ${ordenesAInsertar.length} órdenes de pago exitosamente.`
          : "Finiquito procesado e insertado exitosamente.",
        2800,
      );
      this.toggleView();
      this.currentTabId = "101";
      this.loadPendingData();
    } catch (err: any) {
      console.error("Error insertando finiquito:", err);
      this.utilService.AlertMini(
        "top-end",
        "error",
        err?.message || "Ocurrió un error al procesar el finiquito.",
        4000,
      );
    } finally {
      this.isProcessingAction = false;
      this.cdr.markForCheck();
    }
  }

  private getComponentBadge(comp: string): string {
    const code = this.normalizarCodigoComponente(comp);
    if (code === "EJ") {
      return `<span class="badge prest-comp-badge prest-comp-ej">EJÉRCITO</span>`;
    }
    if (code === "AR") {
      return `<span class="badge prest-comp-badge prest-comp-ar">ARMADA</span>`;
    }
    if (code === "AV") {
      return `<span class="badge prest-comp-badge prest-comp-av">AVIACIÓN</span>`;
    }
    if (code === "GN") {
      return `<span class="badge prest-comp-badge prest-comp-gn">GUARDIA</span>`;
    }
    return `<span class="badge prest-comp-badge prest-comp-default">${comp || "FANB"}</span>`;
  }

  private getStatusBadge(status: any): string {
    const s = String(status ?? "").trim().toUpperCase();
    if (
      s.includes("REVERSAD") ||
      s.includes("ANULAD") ||
      s.includes("INACTIV") ||
      s === "103" ||
      s === "281"
    ) {
      return `<span class="badge prest-status-badge prest-status-reversado"><i class="fas fa-history"></i> REVERSADO</span>`;
    }
    if (s.includes("RECHAZAD") || s === "102") {
      return `<span class="badge prest-status-badge prest-status-rechazado"><i class="fas fa-times-circle"></i> RECHAZADO</span>`;
    }
    if (
      s.includes("PROCESAD") ||
      s.includes("APROBAD") ||
      s.includes("EJECUTAD") ||
      s.includes("ACTIV") ||
      s === "100" ||
      s === "280"
    ) {
      return `<span class="badge prest-status-badge prest-status-aprobado"><i class="fas fa-check-circle"></i> APROBADO</span>`;
    }
    return `<span class="badge prest-status-badge prest-status-pendiente"><i class="fas fa-clock"></i> PENDIENTE</span>`;
  }
}

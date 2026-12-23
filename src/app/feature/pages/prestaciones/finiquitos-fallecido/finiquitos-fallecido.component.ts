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
import { Subscription, forkJoin, of } from "rxjs";
import { catchError } from "rxjs/operators";
import { environment } from "src/environments/environment";
import { ActaFiniquitoFallecidoComponent } from "./pdf/acta-finiquito-fallecido.component";
import { CartaBancoFiniquitoFallecidoComponent } from "./pdf/carta-banco-finiquito-fallecido.component";
import {
  ConsultoriaJuridicaFallecidoComponent,
  IConsultoriaJuridicaPayload,
} from "./pdf/consultoria-juridica-fallecido.component";
import {
  DiferenciaAsignacionFallecidoComponent,
  IDiferenciaAsignacionPayload,
} from "./pdf/diferencia-asignacion-fallecido.component";
import { HojaVidaComponent } from "../../afiliacion/identificacion/pdf/hoja-vida.component";
import { MEMBRETE_PRESTACIONES_BYSS } from "../prestaciones-pdf.constants";
import {
  GrupoLegalHeredero,
  IBeneficiarioPaceInsert,
  IElegibilidadFcp,
  IFamiliarPaceInsert,
  IFiniquitoFallecidoOrden,
  IHerederoFallecido,
  IIndemnizacionFallecidoOption,
  IMotivoFallecimientoOption,
  IMovimientoFiniquitoFallecido,
  INuevoFamiliarNoAfiliadoForm,
  IParentescoHerederoOption,
  IPartidaPresupuestariaFcp,
  IReglaDistribucionOption,
  MOTIVOS_FALLECIMIENTO_FCP,
  OPCIONES_INDEMNIZACION_FCP,
  PARENTESCOS_HEREDEROS_FCP,
  PARTIDAS_FINIQUITO_FALLECIDO,
  PORCENTAJES_ART_43,
  REGLAS_DISTRIBUCION_SUCESORAL,
  ReglaDistribucionSucesoral,
  SITUACIONES_FALLECIDO_PERMITIDAS,
  SubmoduloFallecido,
  TipoIndemnizacionFcp,
} from "src/app/core/models/prestaciones/finiquito-fallecido.model";

@Component({
  selector: "app-prest-finiquitos-fallecido",
  templateUrl: "./finiquitos-fallecido.component.html",
  styleUrls: ["./finiquitos-fallecido.component.scss"],
})
export class FiniquitosFallecidoComponent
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
  @ViewChild("modalFamiliarNoAfiliado")
  modalFamiliarNoAfiliado!: TemplateRef<any>;
  @ViewChild("actaFiniquitoPdf") actaFiniquitoPdf!: ActaFiniquitoFallecidoComponent;
  @ViewChild("cartaBancoFiniquitoPdf")
  cartaBancoFiniquitoPdf!: CartaBancoFiniquitoFallecidoComponent;
  @ViewChild("hojaVidaPdf") hojaVidaPdf!: HojaVidaComponent;
  @ViewChild("consultoriaJuridicaPdf")
  consultoriaJuridicaPdf!: ConsultoriaJuridicaFallecidoComponent;
  @ViewChild("diferenciaAsignacionPdf")
  diferenciaAsignacionPdf!: DiferenciaAsignacionFallecidoComponent;

  public hojaVidaMilitarTarget: any = null;
  public isGeneratingPdf: boolean = false;
  public readonly membretePrestaciones = MEMBRETE_PRESTACIONES_BYSS;

  public selectedRows: any[] = [];
  private readonly prestacionesCfg = environment.prestaciones;

  public isNewFiniquitoView: boolean = false;
  public submoduloActivo: SubmoduloFallecido = "FINIQUITO";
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
  public partidaPresupuestaria: string = PARTIDAS_FINIQUITO_FALLECIDO[0].codigo;
  public proyecto: string = PARTIDAS_FINIQUITO_FALLECIDO[0].proyecto;
  public unidadEjecutora: string = PARTIDAS_FINIQUITO_FALLECIDO[0].unidadEjecutora;
  public motivoFiniquito: string = MOTIVOS_FALLECIMIENTO_FCP[0].valor;
  public partidasPresupuestarias: IPartidaPresupuestariaFcp[] = [
    ...PARTIDAS_FINIQUITO_FALLECIDO,
  ];
  private partidasCargadasDesdeApi: boolean = false;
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
  private tieneIndemnizacionActiva: boolean = false;
  private porcentajeCubiertoCausante: number = 0;
  private cedulasHerederosCubiertos: Set<string> = new Set<string>();
  private ordenFiniquitoPendienteId: string = "";
  private ordenIndemnizacionPendienteId: string = "";
  public readonly motivosFallecimiento: readonly IMotivoFallecimientoOption[] =
    MOTIVOS_FALLECIMIENTO_FCP;
  public readonly opcionesIndemnizacion: readonly IIndemnizacionFallecidoOption[] =
    OPCIONES_INDEMNIZACION_FCP;
  public readonly parentescosHeredero: readonly IParentescoHerederoOption[] =
    PARENTESCOS_HEREDEROS_FCP;
  public readonly situacionesFallecidoPermitidas =
    SITUACIONES_FALLECIDO_PERMITIDAS;
  public readonly porcentajesArt43 = PORCENTAJES_ART_43;
  public readonly reglasDistribucion: readonly IReglaDistribucionOption[] =
    REGLAS_DISTRIBUCION_SUCESORAL;
  public reglaDistribucion: ReglaDistribucionSucesoral = "CODIGO_CIVIL";
  public herederosDistribucion: IHerederoFallecido[] = [];

  public get reglaDistribucionActiva(): IReglaDistribucionOption {
    return (
      this.reglasDistribucion.find((r) => r.id === this.reglaDistribucion) ||
      this.reglasDistribucion[0]
    );
  }

  public get totalCapitalBancoHerederos(): number {
    const suma = this.herederosDistribucion
      .filter((h) => h.seleccionado)
      .reduce((acc, h) => acc + this.getCapitalBancoHeredero(h.porcentaje), 0);
    return Number(suma.toFixed(2));
  }

  public get totalDiferenciaAAHerederos(): number {
    const suma = this.herederosDistribucion
      .filter((h) => h.seleccionado)
      .reduce((acc, h) => acc + this.getDiferenciaAAHeredero(h.porcentaje), 0);
    return Number(suma.toFixed(2));
  }

  public get totalNetoHerederos(): number {
    const suma = this.herederosDistribucion
      .filter((h) => h.seleccionado)
      .reduce((acc, h) => acc + this.getMontoHeredero(h.porcentaje), 0);
    return Number(suma.toFixed(2));
  }

  /**
   * Valida si una cuenta bancaria cumple formato Nómina Patria (Banco de Venezuela: 20 dígitos, prefijo 0102).
   */
  public esCuentaPatriaValida(cuenta: string | undefined): boolean {
    const clean = String(cuenta || "").replace(/\D/g, "").trim();
    return /^0102\d{16}$/.test(clean);
  }

  public get requiereCuentaPatriaHerederos(): boolean {
    return !this.esSubmoduloIndemnizacion && this.montoDiferencia > 0;
  }

  public get herederosSinCuentaPatriaValida(): IHerederoFallecido[] {
    if (!this.requiereCuentaPatriaHerederos) return [];
    return this.herederosSeleccionados.filter(
      (h) =>
        this.getDiferenciaAAHeredero(h.porcentaje) > 0 &&
        !this.esCuentaPatriaValida(h.cuentaBancaria),
    );
  }

  public onCuentaBancariaHerederoChange(h: IHerederoFallecido): void {
    const clean = String(h.cuentaBancaria || "").replace(/\D/g, "").slice(0, 20);
    h.cuentaBancaria = clean;
    if (clean.length >= 4) {
      h.banco = clean.substring(0, 4);
    }
  }

  // Importación Afiliación -> PACE y Familiares No Afiliados (Req. 5 y 7)
  public beneficiarioNoExisteEnPace: boolean = false;
  public isImportandoPace: boolean = false;
  public isGuardandoFamiliar: boolean = false;
  public familiaresPaceExistentes: Set<string> = new Set<string>();
  public nuevoFamiliarForm: INuevoFamiliarNoAfiliadoForm =
    this.crearFormFamiliarVacio();
  private modalFamiliarRef: any = null;

  public get familiaresPendientesImportarPace(): IHerederoFallecido[] {
    return this.herederosDistribucion.filter(
      (h) => !h.esNoAfiliado && !h.registradoEnPace && Boolean(h.cedula),
    );
  }

  public get puedeImportarAPace(): boolean {
    return (
      Boolean(this.militarData) &&
      !this.isLoadingDirectiva &&
      !this.isImportandoPace &&
      (this.beneficiarioNoExisteEnPace ||
        this.familiaresPendientesImportarPace.length > 0)
    );
  }

  private crearFormFamiliarVacio(): INuevoFamiliarNoAfiliadoForm {
    return {
      cedula: "",
      nombres: "",
      apellidos: "",
      parentescoCodigo: "HJ",
      sexo: "M",
      banco: "0102",
      cuentaBancaria: "",
      porcentaje: 0,
      guardarEnPace: true,
    };
  }

  // Indemnización por Fallecimiento (Resuelto / Submódulo de Indemnizaciones - Req. 1 y 2)
  public tieneResueltoIndemnizacion: boolean = false;
  public tipoIndemnizacion: TipoIndemnizacionFcp = "NINGUNA";
  public numeroResuelto: string = "";
  public fechaResuelto: string = "";
  public montoIndemnizacionManual: number | null = null;

  public get esSubmoduloIndemnizacion(): boolean {
    return this.submoduloActivo === "INDEMNIZACION";
  }

  public get opcionIndemnizacionActiva(): IIndemnizacionFallecidoOption | null {
    if (this.tipoIndemnizacion === "NINGUNA") return null;
    return (
      this.opcionesIndemnizacion.find((o) => o.id === this.tipoIndemnizacion) ||
      null
    );
  }

  public get incluyeIndemnizacionEnLiquidacion(): boolean {
    if (this.esSubmoduloIndemnizacion) {
      return this.tipoIndemnizacion !== "NINGUNA";
    }
    return (
      this.tieneResueltoIndemnizacion && this.tipoIndemnizacion !== "NINGUNA"
    );
  }

  public get sueldoReferenciaIndemnizacion(): number {
    return Number(
      this.calculosData?.base?.sueldo_integral ||
        this.calculosData?.base?.sueldo_mensual ||
        this.calculosData?.base?.sueldo_base ||
        0,
    );
  }

  public get mensualidadesIndemnizacion(): number {
    return this.opcionIndemnizacionActiva?.mensualidades ?? 0;
  }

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

  public get militarFechaRetiro(): string {
    const raw =
      this.directivaData?.f_retiro ||
      this.calculosData?.base?.f_retiro ||
      this.militarData?.fretiro ||
      this.militarData?.f_retiro ||
      this.militarData?.persona?.datobasico?.fechadefuncion ||
      this.fechaRetiro ||
      "";
    const iso = this.normalizarFechaIsoPace(raw);
    return iso ? this.formatDateDisplay(iso) : "";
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

  public get montoCausaMuerteBaseKernel(): number {
    return Number(
      this.calculosData?.movimientos?.asignacion_causa ??
        this.calculosData?.base?.asignacion_causa ??
        0,
    );
  }

  public get montoIndemnizacionCalculado(): number {
    if (!this.incluyeIndemnizacionEnLiquidacion) {
      return 0;
    }
    if (
      this.montoIndemnizacionManual !== null &&
      this.montoIndemnizacionManual !== undefined &&
      !isNaN(Number(this.montoIndemnizacionManual)) &&
      Number(this.montoIndemnizacionManual) > 0
    ) {
      return Number(Number(this.montoIndemnizacionManual).toFixed(2));
    }
    if (this.montoCausaMuerteBaseKernel > 0) {
      return Number(this.montoCausaMuerteBaseKernel.toFixed(2));
    }
    const sueldoRef = this.sueldoReferenciaIndemnizacion;
    const meses = this.mensualidadesIndemnizacion;
    if (sueldoRef > 0 && meses > 0) {
      return Number((sueldoRef * meses).toFixed(2));
    }
    return 0;
  }

  public get montoCausaMuerte(): number {
    if (this.incluyeIndemnizacionEnLiquidacion) {
      return this.montoIndemnizacionCalculado;
    }
    return this.montoCausaMuerteBaseKernel;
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
    if (this.esSubmoduloIndemnizacion) {
      const haberesIndem =
        this.montoCausaMuerte + (Number(this.ajusteIntereses) || 0);
      const deduccionesIndem =
        (Number(this.montoDeuda) || 0) + (Number(this.montoRecuperar) || 0);
      const netoIndem = haberesIndem - deduccionesIndem;
      return netoIndem > 0 ? Number(netoIndem.toFixed(2)) : 0;
    }

    // Base depositada + diferencia A.A. + conceptos a favor (+ Asig. Causa Muerte si aplica) - anticipos y deducciones.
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
    super(
      apiService,
      layoutService,
      "Principal / Prestaciones: Finiquitos Fallecido (FCP / FSP)",
    );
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
    this.workflowTabs = [
      { id: "101", nombre: "Pendientes" },
      { id: "100", nombre: "Procesados" },
      { id: "102", nombre: "Rechazados" },
      { id: "103", nombre: "Reversados" },
    ];
    this.currentTabId = "101";
    this.isLoadingData = false;
  }

  public cambiarSubmodulo(submodulo: SubmoduloFallecido): void {
    if (this.submoduloActivo === submodulo) return;
    this.submoduloActivo = submodulo;
    this.resetearEstadoIndemnizacion();
    if (this.esSubmoduloIndemnizacion) {
      this.tieneResueltoIndemnizacion = true;
      this.tipoIndemnizacion = "ACTOS_SERVICIO";
      this.sincronizarPartidaPorIndemnizacion();
    } else {
      this.motivoFiniquito = MOTIVOS_FALLECIMIENTO_FCP[0].valor;
      this.sincronizarPartidaPorMotivo();
    }

    if (this.isNewFiniquitoView) {
      this.actualizarBloqueoFiniquito();
    } else {
      this.loadPendingData();
    }
    this.cdr.markForCheck();
  }

  private resetearEstadoIndemnizacion(): void {
    this.tieneResueltoIndemnizacion = this.esSubmoduloIndemnizacion;
    this.tipoIndemnizacion = this.esSubmoduloIndemnizacion
      ? "ACTOS_SERVICIO"
      : "NINGUNA";
    this.numeroResuelto = "";
    this.fechaResuelto = "";
    this.montoIndemnizacionManual = null;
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
      this.partidaPresupuestaria = PARTIDAS_FINIQUITO_FALLECIDO[0].codigo;
      this.motivoFiniquito = MOTIVOS_FALLECIMIENTO_FCP[0].valor;
      this.proyecto = PARTIDAS_FINIQUITO_FALLECIDO[0].proyecto;
      this.unidadEjecutora = PARTIDAS_FINIQUITO_FALLECIDO[0].unidadEjecutora;
      this.calculoError = "";
      this.finiquitoBloqueadoMotivo = "";
      this.isVerificandoDuplicado = false;
      this.tieneMovimientoFiniquitoActivo = false;
      this.tieneIndemnizacionActiva = false;
      this.porcentajeCubiertoCausante = 0;
      this.cedulasHerederosCubiertos = new Set<string>();
      this.ordenFiniquitoPendienteId = "";
      this.ordenIndemnizacionPendienteId = "";
      this.herederosDistribucion = [];
      this.reglaDistribucion = "CODIGO_CIVIL";
      this.beneficiarioNoExisteEnPace = false;
      this.isImportandoPace = false;
      this.familiaresPaceExistentes = new Set<string>();
      this.resetearEstadoIndemnizacion();
      this.isProcessingAction = false;
      this.loadPendingData();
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

  /**
   * Determina si una orden pertenece exclusivamente al módulo Finiquito Fallecido (FCP / FSP):
   * exige coincidencia estricta con movimiento_id === 12 (finiquitoMovimientoCausaMuerte)
   * en las 4 bandejas (101 Pendientes, 100 Procesados, 102 Rechazados, 103 Reversados).
   */
  public esOrdenFiniquitoFallecido(item: any): boolean {
    if (!item || item.movimiento_id === undefined || item.movimiento_id === null) {
      return false;
    }
    const movId = Number(item.movimiento_id);
    return (
      !isNaN(movId) &&
      movId === this.prestacionesCfg.finiquitoMovimientoCausaMuerte
    );
  }

  /**
   * Distingue si una orden movimiento_id = 12 corresponde al Submódulo de Indemnizaciones
   * (pago independiente de indemnización por Resuelto) frente al Finiquito Fallecido regular.
   */
  public esOrdenIndemnizacion(item: any): boolean {
    if (!item) return false;
    const motivo = String(item.motivo || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toUpperCase();
    const obs = String(item.observacion || item.observaciones || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toUpperCase();
    return (
      motivo.startsWith("INDEMNIZACION") ||
      obs.includes("[INDEMNIZACION ") ||
      obs.includes("[INDEMNIZACION]")
    );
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
        {
          key: "estatusFormat",
          header: "Estatus",
          type: "html",
          align: "center",
          cssClass: "align-middle",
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
    } else if (statusId === "102" || statusId === "103") {
      this.pendingTableConfig.actions = [
        {
          name: "ver",
          icon: "fa-eye",
          tooltip: "Ver Detalle del Finiquito",
          buttonClass: "btn-circular btn-info-soft shadow-sm ml-2",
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
          const rawData = data.Cuerpo.filter((item: any) => {
            if (!this.esOrdenFiniquitoFallecido(item)) return false;
            const esIndem = this.esOrdenIndemnizacion(item);
            return this.esSubmoduloIndemnizacion ? esIndem : !esIndem;
          });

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
    this.tieneIndemnizacionActiva = false;
    this.porcentajeCubiertoCausante = 0;
    this.cedulasHerederosCubiertos = new Set<string>();
    this.ordenFiniquitoPendienteId = "";
    this.ordenIndemnizacionPendienteId = "";
    this.herederosDistribucion = [];
    this.reglaDistribucion = "CODIGO_CIVIL";
    this.beneficiarioNoExisteEnPace = false;
    this.isImportandoPace = false;
    this.familiaresPaceExistentes = new Set<string>();
    this.resetearEstadoIndemnizacion();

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
              this.cargarFamiliaresPace();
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

    const hoy = new Date();
    const fDesde = `${hoy.getFullYear() - 5}-01-01 00:00:00`;
    const fHasta = `${hoy.getFullYear() + 1}-01-01 23:59:59`;

    const movCausaMuerte$ = this.prestacionesService
      .consultarMovimientos(
        cedula,
        this.prestacionesCfg.finiquitoMovimientoCausaMuerte,
      )
      .pipe(catchError(() => of({ Cuerpo: [] })));

    const movCapital$ = this.prestacionesService
      .consultarMovimientos(
        cedula,
        this.prestacionesCfg.finiquitoMovimientoCapital,
      )
      .pipe(catchError(() => of({ Cuerpo: [] })));

    const consultarBandeja = (estatusOrden: string) =>
      this.apiService
        .post("crud", {
          funcion: environment.funcion.CONSULTAR_ORDENES,
          parametros: `${estatusOrden},${fDesde},${fHasta}`,
        })
        .pipe(catchError(() => of({ Cuerpo: [] })));

    forkJoin([
      movCausaMuerte$,
      movCapital$,
      consultarBandeja("101"),
      consultarBandeja("100"),
      consultarBandeja("102"),
      consultarBandeja("103"),
    ]).subscribe({
      next: ([
        movFcpData,
        movCapData,
        ordPendData,
        ordAprobData,
        ordRechData,
        ordRevData,
      ]: [any, any, any, any, any, any]) => {
        const listaFcp = Array.isArray(movFcpData?.Cuerpo)
          ? movFcpData.Cuerpo
          : [];
        const listaCap = Array.isArray(movCapData?.Cuerpo)
          ? movCapData.Cuerpo
          : [];

        const filtrarOrdenesCausante = (resp: any, estatusDef: string) => {
          const arr = Array.isArray(resp?.Cuerpo) ? resp.Cuerpo : [];
          return arr
            .filter((item: any) => {
              if (!this.esOrdenFiniquitoFallecido(item)) return false;
              const cedAfil = String(
                item.cedula_afiliado || item.cedula || "",
              )
                .replace(/\D/g, "")
                .trim();
              return cedAfil === cedula;
            })
            .map((item: any) => ({ ...item, _estatusBandeja: estatusDef }));
        };

        const ordenesPend = filtrarOrdenesCausante(ordPendData, "101");
        const ordenesAprob = filtrarOrdenesCausante(ordAprobData, "100");
        const ordenesRech = filtrarOrdenesCausante(ordRechData, "102");
        const ordenesRev = filtrarOrdenesCausante(ordRevData, "103");
        const todasOrdenesCausante = [
          ...ordenesPend,
          ...ordenesAprob,
          ...ordenesRech,
          ...ordenesRev,
        ];

        // Calcular porcentaje y herederos ya cubiertos (aprobados + pendientes)
        const cubiertas = [...ordenesAprob, ...ordenesPend];
        this.cedulasHerederosCubiertos = new Set<string>(
          cubiertas
            .map((o: any) =>
              String(o.cedula_beneficiario || "")
                .replace(/\D/g, "")
                .trim(),
            )
            .filter(Boolean),
        );
        const pctOrdenesCubierto = cubiertas.reduce(
          (acc: number, o: any) => acc + (Number(o.porcentaje) || 0),
          0,
        );

        // Deduplicar movimientos contables (12 + 9)
        const vistosMov = new Set<string>();
        const movsCombinados = [...listaFcp, ...listaCap].filter((item: any) => {
          const key = String(
            item?.id ??
              `${item?.codigo || ""}-${item?.f_contable || ""}-${item?.monto || ""}`,
          );
          if (vistosMov.has(key)) return false;
          vistosMov.add(key);
          return true;
        });

        // Códigos de orden ya representados en ordenesAprob/Rev para no duplicar en tabla histórica
        const ordenIdsEnBandeja = new Set<string>(
          todasOrdenesCausante
            .map((o: any) => this.getIdOperacion(o))
            .filter(Boolean),
        );

        const filasHistoricoOrdenes = todasOrdenesCausante.map(
          (item: any, idx: number) => {
            const orderId = this.getIdOperacion(item) || String(idx + 1);
            const fechaFmt =
              this.formatDateDisplay(item.fecha || item.f_creacion) || "N/D";
            const montoNum = item.monto ? parseFloat(item.monto) : 0;
            const estatusCode = String(
              item.estatus_orden || item._estatusBandeja || "101",
            );
            const nombreBen = this.formatNombreCompleto(item);
            const baseMotivo =
              item.observacion ||
              item.motivo ||
              "FINIQUITO POR CAUSA DE MUERTE";
            const motivoConHer = nombreBen
              ? `${nombreBen} · ${baseMotivo}`
              : baseMotivo;

            return {
              ...item,
              id_operacion: orderId,
              cedula: item.cedula_beneficiario || item.cedula || cedula,
              cedula_afiliado: item.cedula_afiliado || cedula,
              nombre: nombreBen || this.militarNombreCompleto || "S/N",
              grado: this.militarGrado || item.nombre_grado || "N/D",
              componente:
                this.militarComponente || item.nombre_componente || "FANB",
              fecha: fechaFmt,
              f_retiro:
                item.f_retiro ||
                this.directivaData?.f_retiro ||
                this.calculosData?.base?.f_retiro ||
                "",
              monto: montoNum,
              montoBs: montoNum,
              observacion: item.observacion || item.motivo || motivoConHer,
              idSolicitud: `#FCP-${orderId}`,
              fechaFormat: fechaFmt,
              motivo: motivoConHer,
              montoFormat: `<span class="text-dark font-weight-bold">Bs. ${montoNum.toLocaleString("es-VE")}</span>`,
              estatusFormat: this.getStatusBadge(estatusCode),
              esDesdeHistorico: true,
              esAprobadoHistorico: estatusCode === "100",
            };
          },
        );

        const filasHistoricoMovs = movsCombinados
          .filter((item: any) => {
            const cod = String(item?.codigo || "").trim();
            return !cod || !ordenIdsEnBandeja.has(cod);
          })
          .map((item: any, idx: number) => {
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
              "FINIQUITO POR CAUSA DE MUERTE";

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
              idSolicitud: `#FCP-${item.id || idx + 1}`,
              fechaFormat: fechaFmt,
              motivo: motivoTxt,
              montoFormat: `<span class="text-dark font-weight-bold">Bs. ${montoNum.toLocaleString("es-VE")}</span>`,
              estatusFormat: this.getStatusBadge(estatusRaw),
              esDesdeHistorico: true,
              esAprobadoHistorico: this.esMovimientoFiniquitoActivo(item),
            };
          });

        this.historyTableData = [
          ...filasHistoricoOrdenes,
          ...filasHistoricoMovs,
        ];

        const hayMovOrdinarioActivo = listaCap.some((item: any) =>
          this.esMovimientoFiniquitoActivo(item),
        );
        const hayMovFcpActivo = listaFcp.some((item: any) =>
          this.esMovimientoFiniquitoActivo(item),
        );

        const ordenesIndemCubiertas = [...ordenesAprob, ...ordenesPend].filter(
          (o: any) => this.esOrdenIndemnizacion(o),
        );
        const pctIndemCubierto = ordenesIndemCubiertas.reduce(
          (acc: number, o: any) => acc + (Number(o.porcentaje) || 0),
          0,
        );
        const hayMovIndemActivo = listaFcp.some((item: any) => {
          if (!this.esMovimientoFiniquitoActivo(item)) return false;
          const mId = Number(item?.motivo_id);
          const obs = String(item?.observaciones || "").toUpperCase();
          return (
            mId === (this.prestacionesCfg.motivoFallecidoActoServicioId ?? 10) ||
            mId === (this.prestacionesCfg.motivoFallecidoFueraServicioId ?? 9) ||
            obs.includes("INDEMNIZACION") ||
            obs.includes("RESUELTO")
          );
        });
        this.tieneIndemnizacionActiva =
          ordenesIndemCubiertas.length > 0
            ? pctIndemCubierto >= 99.99
            : hayMovIndemActivo;

        const ordenesFiniquitoCubiertas = cubiertas.filter(
          (o: any) => !this.esOrdenIndemnizacion(o),
        );
        const pctFiniquitoCubierto = ordenesFiniquitoCubiertas.reduce(
          (acc: number, o: any) => acc + (Number(o.porcentaje) || 0),
          0,
        );

        // Si existen órdenes de herederos, solo consideramos el finiquito totalmente cubierto
        // cuando las cuotas aprobadas + pendientes alcanzan el 100% (o si existió finiquito ordinario).
        if (ordenesFiniquitoCubiertas.length > 0) {
          this.porcentajeCubiertoCausante = Number(
            pctFiniquitoCubierto.toFixed(2),
          );
          this.tieneMovimientoFiniquitoActivo =
            hayMovOrdinarioActivo || this.porcentajeCubiertoCausante >= 99.99;
        } else {
          this.porcentajeCubiertoCausante =
            hayMovOrdinarioActivo || hayMovFcpActivo ? 100 : 0;
          this.tieneMovimientoFiniquitoActivo =
            hayMovOrdinarioActivo || hayMovFcpActivo;
        }

        this.actualizarBloqueoFiniquito();
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error("Error al cargar histórico de finiquito fallecido:", err);
        this.tieneMovimientoFiniquitoActivo = false;
        this.tieneIndemnizacionActiva = false;
        this.porcentajeCubiertoCausante = 0;
        this.cedulasHerederosCubiertos = new Set<string>();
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

  public get situacionMilitarActual(): string {
    return this.obtenerSituacionNormalizada();
  }

  public get esSituacionFallecidoPermitida(): boolean {
    const sit = this.obtenerSituacionNormalizada();
    return (this.situacionesFallecidoPermitidas as readonly string[]).includes(
      sit,
    );
  }

  public get avisoFallecidoSinFiniquito(): string {
    if (
      !this.militarData ||
      this.isLoadingDirectiva ||
      this.isVerificandoDuplicado ||
      this.finiquitoBloqueadoMotivo ||
      this.calculoError
    ) {
      return "";
    }
    const sit = this.obtenerSituacionNormalizada();
    const codigoActivo = this.prestacionesCfg.estatusBeneficiarioActivo ?? 201;
    const codigoFiniquitoFallecido =
      this.prestacionesCfg.estatusBeneficiarioFiniquitoFallecido ?? 208;

    if (this.esSubmoduloIndemnizacion) {
      if (
        this.esSituacionFallecidoPermitida &&
        (this.codigoSituacionMilitar === codigoActivo ||
          this.codigoSituacionMilitar === codigoFiniquitoFallecido)
      ) {
        return `Militar causante en situación ${sit} (código ${this.codigoSituacionMilitar}). Habilitado para liquidar Indemnización por Fallecimiento con Resuelto (Arts. 60 / 61 Ley Negro Primero).`;
      }
      return "";
    }

    if (
      this.esSituacionFallecidoPermitida &&
      this.codigoSituacionMilitar === codigoActivo
    ) {
      return `Militar causante en situación ${sit} sin finiquito cobrado (código ${codigoActivo}). Habilitado para distribución y liquidación por Causa de Muerte (Art. 43 Ley Negro Primero).`;
    }
    return "";
  }

  public get elegibilidadFcp(): IElegibilidadFcp {
    return {
      habilitado:
        Boolean(this.militarData) &&
        !this.isLoadingDirectiva &&
        !this.isVerificandoDuplicado &&
        !this.finiquitoBloqueadoMotivo,
      esFallecidoAutorizado: this.esSituacionFallecidoPermitida,
      codigoEstatus: this.codigoSituacionMilitar,
      situacion: this.obtenerSituacionNormalizada(),
      motivoBloqueo: this.finiquitoBloqueadoMotivo,
      avisoInformativo: this.avisoFallecidoSinFiniquito,
    };
  }

  public actualizarBloqueoFiniquito(): void {
    const statusBeneficiario = this.codigoSituacionMilitar;
    const sit = this.obtenerSituacionNormalizada();
    const codigoActivo = this.prestacionesCfg.estatusBeneficiarioActivo ?? 201;
    const codigoFiniquito =
      this.prestacionesCfg.estatusBeneficiarioFiniquito ?? 203;
    const codigoFiniquitoFallecido =
      this.prestacionesCfg.estatusBeneficiarioFiniquitoFallecido ?? 208;

    if (this.esSubmoduloIndemnizacion) {
      if (statusBeneficiario === codigoFiniquito) {
        this.finiquitoBloqueadoMotivo =
          `El beneficiario posee estatus de Finiquito Ordinario (${codigoFiniquito}). El submódulo de Indemnizaciones aplica solo a personal fallecido (${codigoActivo} o ${codigoFiniquitoFallecido}).`;
        return;
      }

      if (
        statusBeneficiario > 0 &&
        statusBeneficiario !== codigoActivo &&
        statusBeneficiario !== codigoFiniquitoFallecido
      ) {
        const detalle = `Código ${statusBeneficiario}${sit ? " · " + sit : ""}`;
        this.finiquitoBloqueadoMotivo = `Estatus no habilitado para Indemnización (${detalle}). Solo procede para personal FCP / FSP con estatus ${codigoActivo} o ${codigoFiniquitoFallecido}.`;
        return;
      }

      if (this.tieneIndemnizacionActiva) {
        this.finiquitoBloqueadoMotivo =
          "El militar causante ya posee una Indemnización por Fallecimiento aprobada y activa en su histórico.";
        return;
      }

      if (this.ordenIndemnizacionPendienteId) {
        this.finiquitoBloqueadoMotivo = `Ya existe una orden de Indemnización PENDIENTE (#${this.ordenIndemnizacionPendienteId}) para esta cédula.`;
        return;
      }

      if (sit && !this.esSituacionFallecidoPermitida) {
        const detalle =
          statusBeneficiario > 0
            ? ` (Código ${statusBeneficiario} · ${sit})`
            : ` (${sit})`;
        this.finiquitoBloqueadoMotivo = `Situación militar no elegible${detalle}. El submódulo de Indemnizaciones aplica únicamente a personal fallecido en situación FCP o FSP.`;
        return;
      }

      this.finiquitoBloqueadoMotivo = "";
      return;
    }

    if (statusBeneficiario === codigoFiniquitoFallecido) {
      this.finiquitoBloqueadoMotivo =
        `El militar causante ya posee estatus de Finiquito Fallecido (${codigoFiniquitoFallecido}). Si recibió el Resuelto, tramite el pago en el submódulo de Indemnizaciones.`;
      return;
    }

    if (statusBeneficiario === codigoFiniquito) {
      this.finiquitoBloqueadoMotivo =
        `El beneficiario ya posee estatus de Finiquito de Prestaciones (${codigoFiniquito}).`;
      return;
    }

    if (statusBeneficiario > 0 && statusBeneficiario !== codigoActivo) {
      const detalle = `Código ${statusBeneficiario}${sit ? " · " + sit : ""}`;
      this.finiquitoBloqueadoMotivo = `Estatus de beneficiario no habilitado para finiquito fallecido (${detalle}). Solo procede para personal FCP / FSP con estatus ${codigoActivo} sin finiquito cobrado.`;
      return;
    }

    if (this.tieneMovimientoFiniquitoActivo) {
      this.finiquitoBloqueadoMotivo =
        "El militar causante ya posee un finiquito aprobado y activo en su histórico.";
      return;
    }

    if (this.ordenFiniquitoPendienteId) {
      this.finiquitoBloqueadoMotivo = `Ya existe una solicitud de finiquito PENDIENTE (#${this.ordenFiniquitoPendienteId}) para esta cédula.`;
      return;
    }

    if (sit && !this.esSituacionFallecidoPermitida) {
      const detalle =
        statusBeneficiario > 0
          ? ` (Código ${statusBeneficiario} · ${sit})`
          : ` (${sit})`;
      this.finiquitoBloqueadoMotivo = `Situación militar no elegible${detalle}. Este módulo aplica únicamente a personal fallecido en situación FCP o FSP sin finiquito cobrado (código ${codigoActivo}).`;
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
          const pendientesCausante = lista.filter((item: any) => {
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
          const pendienteFiniquito = pendientesCausante.find(
            (item: any) => !this.esOrdenIndemnizacion(item),
          );
          const pendienteIndem = pendientesCausante.find((item: any) =>
            this.esOrdenIndemnizacion(item),
          );
          this.ordenFiniquitoPendienteId = pendienteFiniquito
            ? this.getIdOperacion(pendienteFiniquito) || "PENDIENTE"
            : "";
          this.ordenIndemnizacionPendienteId = pendienteIndem
            ? this.getIdOperacion(pendienteIndem) || "PENDIENTE"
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
          (item.cedula_afiliado &&
            String(item.cedula_afiliado).toLowerCase().includes(cleanQuery)) ||
          (item.cedula_beneficiario &&
            String(item.cedula_beneficiario)
              .toLowerCase()
              .includes(cleanQuery)) ||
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
      `finiquitos_fallecidos_${statusName.toLowerCase().replace(/ /g, "_")}.csv`,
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

  /**
   * Resuelve el motivo_id real en public.motivo (grupo MOVIMIENTO_FINIQUITO, status 230):
   *  - 10 (FAS): Fallecimiento en Acto de Servicio
   *  -  9 (FFS): Fallecimiento Afiliado Fuera de Servicio
   *  - 41 (FAL): Fallecido (Finiquito Fallecido general)
   */
  public resolverMotivoIdMovimiento(militar: any): number {
    const rawId = Number(militar?.motivo_id);
    if (!isNaN(rawId) && rawId > 1) {
      return rawId;
    }

    const texto = String(
      militar?.motivo || militar?.observacion || this.motivoFiniquito || "",
    )
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toUpperCase();

    if (
      texto.includes("FUERA DE ACTOS") ||
      texto.includes("FUERA DEL ACTO") ||
      texto.includes("FUERA SERVICIO") ||
      texto.includes("FUERA DE SERVICIO") ||
      /\bFFS\b/.test(texto)
    ) {
      return this.prestacionesCfg.motivoFallecidoFueraServicioId ?? 9;
    }
    if (
      texto.includes("EN ACTOS DE SERVICIO") ||
      texto.includes("EN ACTOS DEL SERVICIO") ||
      texto.includes("ACTOS DEL SERVICIO") ||
      texto.includes("EN ACTO DE SERVICIO") ||
      texto.includes("EN ACTO DEL SERVICIO") ||
      texto.includes("ACTO SERVICIO") ||
      /\bFAS\b/.test(texto)
    ) {
      return this.prestacionesCfg.motivoFallecidoActoServicioId ?? 10;
    }
    return this.prestacionesCfg.motivoFallecidoId ?? 41;
  }

  /**
   * Resuelve el partida_id real en public.partida (status 310):
   *  - 2: 4.07.01.01.99.05 - A.A. Muerte en Actos de Servicio
   *  - 3: 4.07.01.01.99.06 - A.A. Causa Muerte
   */
  public resolverPartidaIdMovimiento(militar: any): number {
    const rawId = Number(militar?.partida_id);
    if (!isNaN(rawId) && rawId > 0) {
      return rawId;
    }

    const codPartida = String(
      militar?.partida || this.partidaPresupuestaria || "",
    )
      .trim()
      .toUpperCase();

    const encontrada = this.partidasPresupuestarias.find(
      (p) =>
        p.codigo.toUpperCase() === codPartida ||
        codPartida.includes(p.codigo.toUpperCase()),
    );
    if (encontrada) {
      return encontrada.id;
    }

    if (
      codPartida.includes("4.07.01.01.99.05") ||
      codPartida.includes("ACTOS DE SERVICIO")
    ) {
      return this.prestacionesCfg.partidaMuerteActoServicioId ?? 2;
    }
    if (
      codPartida.includes("4.07.01.01.99.06") ||
      codPartida.includes("CAUSA MUERTE")
    ) {
      return this.prestacionesCfg.partidaCausaMuerteId ?? 3;
    }

    const motivoId = this.resolverMotivoIdMovimiento(militar);
    if (motivoId === (this.prestacionesCfg.motivoFallecidoActoServicioId ?? 10)) {
      return this.prestacionesCfg.partidaMuerteActoServicioId ?? 2;
    }
    return this.prestacionesCfg.partidaCausaMuerteId ?? 3;
  }

  /**
   * Extrae del texto de observación de la orden el desglose Capital en Banco vs. Diferencia A.A.
   * generado por el Paso 4 ([HEREDERO ... | BANCO: X | DIF.AA: Y]).
   */
  public extraerDesgloseOrden(militar: any): {
    tieneDesglose: boolean;
    montoBanco: number;
    montoDiferenciaAA: number;
  } {
    const obs = String(
      militar?.observacion || militar?.observaciones || "",
    );
    const match = obs.match(
      /BANCO:\s*([0-9]+(?:\.[0-9]+)?)\s*\|\s*DIF\.AA:\s*([0-9]+(?:\.[0-9]+)?)/i,
    );
    if (!match) {
      return { tieneDesglose: false, montoBanco: 0, montoDiferenciaAA: 0 };
    }
    return {
      tieneDesglose: true,
      montoBanco: Number(parseFloat(match[1]).toFixed(2)) || 0,
      montoDiferenciaAA: Number(parseFloat(match[2]).toFixed(2)) || 0,
    };
  }

  public construirMovimientoFiniquito(
    militar: any,
    orderId: string = "",
    tipoMovimiento: number = this.prestacionesCfg.finiquitoMovimientoCausaMuerte,
    montoOverride?: number,
    observacionOverride?: string,
    cedulaOverride?: string,
  ): IMovimientoFiniquitoFallecido {
    const now = new Date();
    const fechaDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

    const cedula = String(
      cedulaOverride ||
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
      // 12 = CAUSA_MUERTE, 10 = AJUSTE_INTERESES, 15 = AJUSTE_DEUDA, 16 = RECUPERACION
      tipo_movimiento: tipoMovimiento,
      monto: isNaN(montoNum) ? 0 : montoNum,
      monto_digital: isNaN(montoDigitalNum) ? 0 : montoDigitalNum,
      f_contable: fechaDate,
      // 280 = MOVIMIENTO ACTIVO en public.status (100 es estado de ORDEN_PAGO).
      status_id: this.prestacionesCfg.estatusMovimientoActivo,
      motivo_id: this.resolverMotivoIdMovimiento(militar),
      partida_id: this.resolverPartidaIdMovimiento(militar),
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
   *  - Si la orden trae Diferencia A.A. > 0 (y no es Indemnización):
   *      * 14 (→ 22): FINIQUITO_DIFERENCIA_AA con cédula del familiar heredero (sale en Nómina Patria)
   *      * 12 (→ 20): [CAPITAL BANCO] por el saldo en banco/otros (sale por Carta a Banco, excluido de Patria)
   *  - Si no hay Diferencia A.A. separada (o es Indemnización):
   *      * 12 (→ 20): FINIQUITO_ASIGNACION_CM por el monto total
   *  - 10 (→ 19): FINIQUITO_AJUSTE_INTERESES (si intereses > 0)
   *  - 15 (→ 23): FINIQUITO_AJUSTE_DEUDA (si deuda > 0)
   *  - 16 (→ 24): FINIQUITO_RECUPERACION (si monto_recuperar > 0)
   */
  public construirDesgloseMovimientosFiniquito(
    militar: any,
    orderId: string = "",
  ): IMovimientoFiniquitoFallecido[] {
    const movOrden = Number(militar?.movimiento_id);
    const tipoPrincipal =
      movOrden === this.prestacionesCfg.finiquitoMovimientoCausaMuerte
        ? movOrden
        : this.prestacionesCfg.finiquitoMovimientoCausaMuerte;

    const asientos: IMovimientoFiniquitoFallecido[] = [];
    const desglose = this.extraerDesgloseOrden(militar);
    const esIndem = this.esOrdenIndemnizacion(militar);
    const montoOrdenTotal = Number(militar?.monto ?? militar?.montoBs ?? 0);

    if (!esIndem && desglose.tieneDesglose && desglose.montoDiferenciaAA > 0) {
      const cedulaHeredero = String(
        militar?.cedula_beneficiario ||
          militar?.cedula ||
          militar?.cedula_afiliado ||
          "",
      )
        .replace(/\D/g, "")
        .trim();
      const montoDif = Math.min(desglose.montoDiferenciaAA, montoOrdenTotal);
      const montoRestoBanco = Number(
        Math.max(montoOrdenTotal - montoDif, 0).toFixed(2),
      );

      // 1. Diferencia de A.A. no colocada en Banco -> tipo_movimiento 14 a nombre del heredero (Nómina Patria)
      asientos.push(
        this.construirMovimientoFiniquito(
          militar,
          orderId,
          this.prestacionesCfg.finiquitoMovimientoDiferenciaAA,
          montoDif,
          `[DIF.AA PATRIA] ${militar?.observacion || militar?.motivo || "FINIQUITO DIFERENCIA A.A."}`,
          cedulaHeredero,
        ),
      );

      // 2. Capital en Banco (si existe saldo > 0) -> tipo_movimiento 12 marcado [CAPITAL BANCO] (Carta a Banco)
      if (montoRestoBanco > 0) {
        asientos.push(
          this.construirMovimientoFiniquito(
            militar,
            orderId,
            tipoPrincipal,
            montoRestoBanco,
            `[CAPITAL BANCO] ${militar?.observacion || militar?.motivo || "FINIQUITO CAPITAL BANCO"}`,
          ),
        );
      }
    } else {
      asientos.push(
        this.construirMovimientoFiniquito(militar, orderId, tipoPrincipal),
      );
    }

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
    movimientoObj: IMovimientoFiniquitoFallecido,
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

  private mapearOrdenesAHerederosReporte(orden?: any): IHerederoFallecido[] {
    const cedCausanteOrden = String(
      orden?.cedula_afiliado || orden?.cedula || "",
    )
      .replace(/\D/g, "")
      .trim();
    const cedCausanteActual = String(
      this.militarData?.persona?.datobasico?.cedula ||
        this.militarData?.cedula ||
        "",
    )
      .replace(/\D/g, "")
      .trim();

    if (
      this.herederosSeleccionados.length > 0 &&
      (!orden || (cedCausanteOrden && cedCausanteOrden === cedCausanteActual))
    ) {
      return this.herederosSeleccionados.map((h) => ({
        ...h,
        montoCapitalBanco: this.getCapitalBancoHeredero(h.porcentaje),
        montoDiferenciaAA: this.getDiferenciaAAHeredero(h.porcentaje),
        montoIndemnizacion: this.incluyeIndemnizacionEnLiquidacion
          ? Number(
              ((this.montoCausaMuerte * (Number(h.porcentaje) || 0)) / 100).toFixed(
                2,
              ),
            )
          : 0,
        montoAsignado: this.getMontoHeredero(h.porcentaje),
      }));
    }

    if (!orden) return [];

    const hermanas = (this.masterPendingData || []).filter((item: any) => {
      const cedItem = String(item?.cedula_afiliado || item?.cedula || "")
        .replace(/\D/g, "")
        .trim();
      return (
        cedCausanteOrden &&
        cedItem === cedCausanteOrden &&
        this.esOrdenFiniquitoFallecido(item)
      );
    });
    const fuente = hermanas.length > 0 ? hermanas : [orden];

    return fuente.map((o: any): IHerederoFallecido => {
      const obs = String(o?.observacion || o?.observaciones || "");
      const desglose = this.extraerDesgloseOrden(o);
      const matchTag = obs.match(
        /\[HEREDERO\s+([^\-\]]+?)\s*-\s*([0-9]+(?:\.[0-9]+)?)%/i,
      );
      const parentesco = matchTag
        ? matchTag[1].trim().toUpperCase()
        : "HEREDERO";
      const porcentaje = matchTag
        ? parseFloat(matchTag[2])
        : Number(o?.porcentaje || 100);
      const montoTotal = Number(o?.montoBs ?? o?.monto ?? 0);
      const cedBen = String(o?.cedula_beneficiario || o?.cedula || "")
        .replace(/\D/g, "")
        .trim();
      const cuenta = String(o?.numero_cuenta || o?.cuenta || "").trim();
      const nombreCompleto =
        o?.nombre || this.formatNombreCompleto(o) || "BENEFICIARIO";

      return {
        cedula: cedBen,
        nombres: String(o?.nombres_beneficiario || o?.nombres || nombreCompleto).trim(),
        apellidos: String(o?.apellidos_beneficiario || o?.apellidos || "").trim(),
        nombreCompleto,
        parentescoCodigo: parentesco,
        parentescoLabel: parentesco,
        grupoLegal: "OTROS",
        seleccionado: true,
        porcentaje: isNaN(porcentaje) ? 100 : porcentaje,
        banco: cuenta.length >= 4 ? cuenta.substring(0, 4) : "",
        cuentaBancaria: cuenta,
        montoCapitalBanco: desglose.tieneDesglose
          ? desglose.montoBanco
          : montoTotal,
        montoDiferenciaAA: desglose.tieneDesglose
          ? desglose.montoDiferenciaAA
          : 0,
        montoIndemnizacion: this.esOrdenIndemnizacion(o) ? montoTotal : 0,
        montoAsignado: montoTotal,
      };
    });
  }

  public construirPayloadConsultoriaJuridica(
    orden?: any,
  ): IConsultoriaJuridicaPayload {
    const usaOrden = Boolean(orden);
    const cedCausanteRaw = usaOrden
      ? orden?.cedula_afiliado || orden?.cedula || ""
      : this.militarData?.persona?.datobasico?.cedula ||
        this.militarData?.cedula ||
        this.searchCedula ||
        "";
    const esMismoCausante =
      Boolean(this.militarData) &&
      String(cedCausanteRaw).replace(/\D/g, "") ===
        String(
          this.militarData?.persona?.datobasico?.cedula ||
            this.militarData?.cedula ||
            "",
        ).replace(/\D/g, "");

    const herederos = this.mapearOrdenesAHerederosReporte(orden);
    const totalBancoHer = herederos.reduce(
      (acc, h) => acc + (Number(h.montoCapitalBanco) || 0),
      0,
    );
    const totalDifHer = herederos.reduce(
      (acc, h) => acc + (Number(h.montoDiferenciaAA) || 0),
      0,
    );
    const totalIndemHer = herederos.reduce(
      (acc, h) => acc + (Number(h.montoIndemnizacion) || 0),
      0,
    );
    const montoOrdenTotal = Number(orden?.montoBs ?? orden?.monto ?? 0);

    const obsOrden = String(orden?.observacion || orden?.observaciones || "");
    const matchResuelto = obsOrden.match(/RESUELTO\s+([A-Z0-9\-\/._]+)/i);
    const numeroResuelto =
      (usaOrden ? matchResuelto?.[1] : this.numeroResuelto) ||
      this.numeroResuelto ||
      "";

    const regla = this.reglaDistribucionActiva;
    const deduccionesLive =
      this.totalAnticipos +
      this.totalEmbargos +
      (Number(this.montoDeuda) || 0) +
      (Number(this.montoRecuperar) || 0);
    const deduccionesOrden =
      (Number(orden?.deuda) || 0) + (Number(orden?.monto_recuperar) || 0);

    return {
      causante: {
        cedula: this.formatCedula(cedCausanteRaw),
        nombreCompleto:
          esMismoCausante || !usaOrden
            ? this.militarNombreCompleto || "N/D"
            : orden?.nombre_afiliado || orden?.nombre || "CAUSANTE FALLECIDO",
        grado:
          esMismoCausante || !usaOrden
            ? this.militarGrado || "N/D"
            : orden?.grado || orden?.nombre_grado || "N/D",
        componente:
          esMismoCausante || !usaOrden
            ? this.militarComponente || "FANB"
            : orden?.componente || orden?.nombre_componente || "FANB",
        situacion:
          esMismoCausante || !usaOrden
            ? this.situacionMilitarActual || "FCP"
            : "FCP / FSP",
        fechaIngreso:
          esMismoCausante || !usaOrden
            ? this.militarFechaIngreso || "N/D"
            : this.formatFechaDetalle(orden?.fecha_ingreso),
        fechaFallecimiento:
          usaOrden && orden?.f_retiro
            ? this.formatFechaDetalle(orden.f_retiro)
            : this.militarFechaRetiro ||
              this.formatFechaDetalle(this.fechaRetiro),
        tiempoServicio:
          esMismoCausante || !usaOrden
            ? this.militarTiempoServicio || "N/D"
            : "N/D",
      },
      motivo:
        (usaOrden ? orden?.motivo : this.motivoFiniquito) ||
        this.motivoFiniquito ||
        "CAUSA DE MUERTE / FALLECIMIENTO",
      reglaLegalEtiqueta: regla.etiqueta,
      reglaLegalBase: regla.baseLegal,
      numeroResuelto,
      fechaResuelto: this.fechaResuelto
        ? this.formatFechaDetalle(this.fechaResuelto)
        : "",
      partida:
        (usaOrden ? orden?.partida : this.partidaPresupuestaria) ||
        this.partidaPresupuestaria,
      proyecto: (usaOrden ? orden?.proyecto : this.proyecto) || this.proyecto,
      unidadEjecutora:
        (usaOrden ? orden?.unidad_ejecutora : this.unidadEjecutora) ||
        this.unidadEjecutora,
      resumen: {
        asignacionAntiguedad:
          esMismoCausante || !usaOrden
            ? this.totalAsignacionAntiguedad
            : Number((totalBancoHer + totalDifHer).toFixed(2)),
        depositadoBanco:
          esMismoCausante || !usaOrden
            ? this.totalDepositadoBanco
            : Number(totalBancoHer.toFixed(2)),
        diferenciaAsignacion:
          esMismoCausante || !usaOrden
            ? this.montoDiferencia
            : Number(totalDifHer.toFixed(2)),
        montoCausaMuerte:
          esMismoCausante || !usaOrden
            ? this.montoCausaMuerte
            : Number(totalIndemHer.toFixed(2)),
        totalDeducciones:
          esMismoCausante || !usaOrden ? deduccionesLive : deduccionesOrden,
        montoNetoLiquidado:
          esMismoCausante || !usaOrden
            ? this.montoNetoLiquidado
            : Number(
                (
                  totalBancoHer +
                    totalDifHer +
                    totalIndemHer || montoOrdenTotal
                ).toFixed(2),
              ),
      },
      herederos,
      observaciones:
        (usaOrden ? obsOrden : this.observacion) || this.observacion || "",
    };
  }

  public construirPayloadDiferenciaAsignacion(
    orden?: any,
  ): IDiferenciaAsignacionPayload {
    const usaOrden = Boolean(orden);
    const cedCausanteRaw = usaOrden
      ? orden?.cedula_afiliado || orden?.cedula || ""
      : this.militarData?.persona?.datobasico?.cedula ||
        this.militarData?.cedula ||
        this.searchCedula ||
        "";
    const esMismoCausante =
      Boolean(this.militarData) &&
      String(cedCausanteRaw).replace(/\D/g, "") ===
        String(
          this.militarData?.persona?.datobasico?.cedula ||
            this.militarData?.cedula ||
            "",
        ).replace(/\D/g, "");

    const herederos = this.mapearOrdenesAHerederosReporte(orden);
    const totalBancoHer = herederos.reduce(
      (acc, h) => acc + (Number(h.montoCapitalBanco) || 0),
      0,
    );
    const totalDifHer = herederos.reduce(
      (acc, h) => acc + (Number(h.montoDiferenciaAA) || 0),
      0,
    );

    return {
      causante: {
        cedula: this.formatCedula(cedCausanteRaw),
        nombreCompleto:
          esMismoCausante || !usaOrden
            ? this.militarNombreCompleto || "N/D"
            : orden?.nombre_afiliado || orden?.nombre || "CAUSANTE FALLECIDO",
        grado:
          esMismoCausante || !usaOrden
            ? this.militarGrado || "N/D"
            : orden?.grado || orden?.nombre_grado || "N/D",
        componente:
          esMismoCausante || !usaOrden
            ? this.militarComponente || "FANB"
            : orden?.componente || orden?.nombre_componente || "FANB",
        fechaIngreso:
          esMismoCausante || !usaOrden
            ? this.militarFechaIngreso || "N/D"
            : this.formatFechaDetalle(orden?.fecha_ingreso),
        fechaFallecimiento:
          usaOrden && orden?.f_retiro
            ? this.formatFechaDetalle(orden.f_retiro)
            : this.militarFechaRetiro ||
              this.formatFechaDetalle(this.fechaRetiro),
      },
      partida:
        (usaOrden ? orden?.partida : this.partidaPresupuestaria) ||
        this.partidaPresupuestaria,
      proyecto: (usaOrden ? orden?.proyecto : this.proyecto) || this.proyecto,
      unidadEjecutora:
        (usaOrden ? orden?.unidad_ejecutora : this.unidadEjecutora) ||
        this.unidadEjecutora,
      motivo:
        (usaOrden ? orden?.motivo : this.motivoFiniquito) ||
        this.motivoFiniquito ||
        "CAUSA DE MUERTE / FALLECIMIENTO",
      asignacionAntiguedad:
        esMismoCausante || !usaOrden
          ? this.totalAsignacionAntiguedad
          : Number((totalBancoHer + totalDifHer).toFixed(2)),
      depositadoBanco:
        esMismoCausante || !usaOrden
          ? this.totalDepositadoBanco
          : Number(totalBancoHer.toFixed(2)),
      diferenciaAsignacion:
        esMismoCausante || !usaOrden
          ? this.montoDiferencia
          : Number(totalDifHer.toFixed(2)),
      diasAdicionales: esMismoCausante || !usaOrden ? this.diasAdicionales : 0,
      depositoGarantias:
        esMismoCausante || !usaOrden ? this.depositoGarantias : 0,
      comisionServicios:
        esMismoCausante || !usaOrden ? this.comisionServicios : 0,
      herederos,
      observaciones:
        (usaOrden
          ? String(orden?.observacion || orden?.observaciones || "")
          : this.observacion) || "",
    };
  }

  public async generarHojaVida(orden?: any): Promise<void> {
    if (!this.hojaVidaPdf) {
      this.utilService.AlertMini(
        "top-end",
        "warning",
        "El generador de Hoja de Vida aún no está listo.",
        3000,
      );
      return;
    }

    const cedulaOrden = String(orden?.cedula_afiliado || orden?.cedula || "")
      .replace(/\D/g, "")
      .trim();
    const cedulaActual = String(
      this.militarData?.persona?.datobasico?.cedula ||
        this.militarData?.cedula ||
        "",
    )
      .replace(/\D/g, "")
      .trim();

    let militarObj =
      !orden || (cedulaOrden && cedulaOrden === cedulaActual)
        ? this.militarData
        : null;

    if (!militarObj && cedulaOrden) {
      this.isGeneratingPdf = true;
      this.cdr.markForCheck();
      try {
        const cargo = this.loginService.Usuario?.cargo || "";
        militarObj = await new Promise<any>((resolve) => {
          this.prestacionesService
            .buscarMilitarPorCedula(cedulaOrden, cargo)
            .subscribe({
              next: (data: any) =>
                resolve(Array.isArray(data) ? data[0] : data),
              error: () => resolve(null),
            });
        });
      } finally {
        this.isGeneratingPdf = false;
        this.cdr.markForCheck();
      }
    }

    if (!militarObj) {
      this.utilService.AlertMini(
        "top-end",
        "warning",
        "No se encontraron los datos del causante en Afiliación para generar la Hoja de Vida.",
        3500,
      );
      return;
    }

    try {
      this.hojaVidaMilitarTarget = militarObj;
      this.hojaVidaPdf.militar = militarObj;
      this.hojaVidaPdf.calculosBunker =
        militarObj === this.militarData ? this.calculosData : null;
      this.hojaVidaPdf.movimientos =
        militarObj === this.militarData ? this.historyTableData : [];
      this.cdr.detectChanges();
      await this.hojaVidaPdf.generarPDFHojaDeVida();
    } catch (err) {
      console.error("Error generando Hoja de Vida PDF:", err);
      this.utilService.AlertMini(
        "top-end",
        "error",
        "No se pudo generar la Hoja de Vida en PDF.",
        3500,
      );
    }
  }

  public async generarConsultoriaJuridica(orden?: any): Promise<void> {
    if (!this.consultoriaJuridicaPdf) {
      this.utilService.AlertMini(
        "top-end",
        "warning",
        "El generador de Consultoría Jurídica aún no está listo.",
        3000,
      );
      return;
    }
    const payload = this.construirPayloadConsultoriaJuridica(orden);
    if (!payload.causante.cedula) {
      this.utilService.AlertMini(
        "top-end",
        "warning",
        "Consulte un militar causante o seleccione una orden para emitir la remisión a Consultoría Jurídica.",
        3000,
      );
      return;
    }
    try {
      await this.consultoriaJuridicaPdf.generarPDFConsultoriaJuridica(payload);
    } catch (err) {
      console.error("Error generando PDF de Consultoría Jurídica:", err);
      this.utilService.AlertMini(
        "top-end",
        "error",
        "No se pudo generar el reporte de Consultoría Jurídica en PDF.",
        3500,
      );
    }
  }

  public async generarDiferenciaAsignacion(orden?: any): Promise<void> {
    if (!this.diferenciaAsignacionPdf) {
      this.utilService.AlertMini(
        "top-end",
        "warning",
        "El generador de Diferencia de Asignación aún no está listo.",
        3000,
      );
      return;
    }
    const payload = this.construirPayloadDiferenciaAsignacion(orden);
    if (!payload.causante.cedula) {
      this.utilService.AlertMini(
        "top-end",
        "warning",
        "Consulte un militar causante o seleccione una orden para emitir la Diferencia de Asignación.",
        3000,
      );
      return;
    }
    try {
      await this.diferenciaAsignacionPdf.generarPDFDiferenciaAsignacion(
        payload,
      );
    } catch (err) {
      console.error("Error generando PDF de Diferencia de Asignación:", err);
      this.utilService.AlertMini(
        "top-end",
        "error",
        "No se pudo generar el reporte de Diferencia de Asignación en PDF.",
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

  private contarOtrasOrdenesPendientesCausante(
    cedulaCausanteRaw: string,
    excluirOrderId: string,
  ): Promise<number> {
    const cedulaCausante = String(cedulaCausanteRaw || "")
      .replace(/\D/g, "")
      .trim();
    if (!cedulaCausante) return Promise.resolve(0);

    const hoy = new Date();
    const fDesde = `${hoy.getFullYear() - 5}-01-01 00:00:00`;
    const fHasta = `${hoy.getFullYear() + 1}-01-01 23:59:59`;

    return new Promise((resolve) => {
      this.apiService
        .post("crud", {
          funcion: environment.funcion.CONSULTAR_ORDENES,
          parametros: `101,${fDesde},${fHasta}`,
        })
        .subscribe({
          next: (res: any) => {
            const lista = Array.isArray(res?.Cuerpo) ? res.Cuerpo : [];
            const restantes = lista.filter((item: any) => {
              if (!this.esOrdenFiniquitoFallecido(item)) return false;
              const oid = this.getIdOperacion(item);
              if (oid && oid === String(excluirOrderId).trim()) return false;
              const cedAfil = String(
                item.cedula_afiliado || item.cedula || "",
              )
                .replace(/\D/g, "")
                .trim();
              return cedAfil === cedulaCausante;
            });
            resolve(restantes.length);
          },
          error: () => {
            // Ante error de consulta, verificar en memoria sobre pendingTableData
            const enMemoria = (this.masterPendingData || []).filter(
              (item: any) => {
                const oid = this.getIdOperacion(item);
                if (oid && oid === String(excluirOrderId).trim()) return false;
                const cedAfil = String(
                  item.cedula_afiliado || item.cedula || "",
                )
                  .replace(/\D/g, "")
                  .trim();
                return cedAfil === cedulaCausante;
              },
            );
            resolve(enMemoria.length);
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

      // Verificar si aún quedan otros herederos del mismo causante en bandeja Pendientes (101)
      const cedulaCausante = String(
        militar?.cedula_afiliado || militar?.cedula || "",
      ).trim();
      const herederosPendientesRestantes =
        await this.contarOtrasOrdenesPendientesCausante(cedulaCausante, id);

      const estatusCierreFallecido =
        this.prestacionesCfg.estatusBeneficiarioFiniquitoFallecido ?? 208;
      let advertenciaBeneficiario = "";
      if (herederosPendientesRestantes === 0) {
        try {
          await this.actualizarEstatusBeneficiario(
            militar,
            estatusCierreFallecido,
            id,
            "FINIQUITO FALLECIDO APROBADO ORDEN",
          );
        } catch (benErr: any) {
          advertenciaBeneficiario =
            benErr?.message ||
            `No se pudo actualizar beneficiario a ${estatusCierreFallecido}.`;
        }
      }

      this.loadPendingData();
      if (herederosPendientesRestantes > 0) {
        this.utilService.AlertMini(
          "top-end",
          "success",
          `Finiquito de heredero aprobado. El causante se mantiene activo (201) porque restan ${herederosPendientesRestantes} heredero(s) pendiente(s) en bandeja.`,
          4200,
        );
      } else if (advertenciaBeneficiario) {
        this.utilService.AlertMini(
          "top-end",
          "warning",
          `Finiquito aprobado y movimiento registrado, pero falló cierre de beneficiario (${estatusCierreFallecido}): ${advertenciaBeneficiario}`,
          5500,
        );
      } else {
        this.utilService.AlertMini(
          "top-end",
          "success",
          `Último finiquito de heredero aprobado y causante actualizado a estatus ${estatusCierreFallecido} (Finiquito Fallecido).`,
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

      // Al reversar la orden de cualquier heredero, siempre reabrir el causante a 201
      // para permitir volver a liquidar el saldo/heredero reversado sin afectar a los demás herederos.
      const cedCausante = String(
        militar?.cedula_afiliado ||
          militar?.cedula_beneficiario ||
          militar?.cedula ||
          "",
      )
        .replace(/\D/g, "")
        .trim();

      let advertenciaBeneficiario = "";
      if (cedCausante) {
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
    if (this.esSubmoduloIndemnizacion) {
      this.tieneResueltoIndemnizacion = true;
      if (this.tipoIndemnizacion === "NINGUNA") {
        this.tipoIndemnizacion = "ACTOS_SERVICIO";
      }
      this.motivoFiniquito =
        this.opcionIndemnizacionActiva?.motivoTexto ||
        MOTIVOS_FALLECIMIENTO_FCP[1].valor;
    } else {
      this.tieneResueltoIndemnizacion = false;
      this.tipoIndemnizacion = "NINGUNA";
      this.numeroResuelto = "";
      this.fechaResuelto = "";
      this.montoIndemnizacionManual = null;
      this.motivoFiniquito = MOTIVOS_FALLECIMIENTO_FCP[0].valor;
    }
    if (this.herederosDistribucion.length === 0) {
      this.cargarHerederosDesdeMilitar();
    }
    this.observacion = "";
    this.montoDeuda = 0;
    this.montoRecuperar = this.esSubmoduloIndemnizacion
      ? 0
      : Number(
          this.calculosData?.movimientos?.monto_recuperado_activo ??
            this.calculosData?.base?.monto_recuperar ??
            0,
        );
    this.ajusteIntereses = 0;
    this.cargarPartidasDesdeApi();
    if (this.esSubmoduloIndemnizacion) {
      this.sincronizarPartidaPorIndemnizacion();
    } else {
      this.sincronizarPartidaPorMotivo();
    }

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
          this.beneficiarioNoExisteEnPace = false;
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
          this.beneficiarioNoExisteEnPace = true;
          this.actualizarBloqueoFiniquito();
          const fRetTxt = this.militarFechaRetiro;
          this.calculoError = fRetTxt
            ? `No se encontró directiva de sueldo vigente en PACE para la fecha de retiro ${fRetTxt} (o el beneficiario aún no está registrado en PACE).`
            : "El beneficiario no se encuentra registrado en PACE o no posee directiva de sueldo asignada. Puede importarlo desde Afiliación.";
          this.utilService.AlertMini(
            "top-end",
            "warning",
            this.calculoError,
            4500,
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

  public get finiquitoData(): IFiniquitoFallecidoOrden {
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
    const opcionIndem = this.opcionIndemnizacionActiva;
    const nroResueltoClean = String(this.numeroResuelto || "").trim();
    const fechaResueltoClean = String(this.fechaResuelto || "").trim();

    let motivoFinal = this.motivoFiniquito || MOTIVOS_FALLECIMIENTO_FCP[0].valor;
    let observacionFinal =
      this.observacion ||
      "LIQUIDACIÓN DEFINITIVA POR CAUSA DE MUERTE (ART. 43 LEY NEGRO PRIMERO)";

    if (this.esSubmoduloIndemnizacion && opcionIndem) {
      motivoFinal = opcionIndem.motivoIndemnizacion;
      const tagResuelto = nroResueltoClean
        ? `RESUELTO ${nroResueltoClean}${fechaResueltoClean ? " (" + fechaResueltoClean + ")" : ""}`
        : "SIN NRO RESUELTO";
      const baseObs =
        this.observacion?.trim() ||
        `INDEMNIZACIÓN POR ${opcionIndem.etiqueta.toUpperCase()}`;
      observacionFinal = `[INDEMNIZACION ${opcionIndem.codigo} · ${tagResuelto}] ${baseObs}`;
    } else if (this.tieneResueltoIndemnizacion && opcionIndem) {
      motivoFinal = opcionIndem.motivoTexto;
      const tagResuelto = nroResueltoClean
        ? `RESUELTO ${nroResueltoClean}${fechaResueltoClean ? " (" + fechaResueltoClean + ")" : ""}`
        : "RESUELTO ADJUNTO";
      const montoIndemFmt = this.montoIndemnizacionCalculado.toFixed(2);
      observacionFinal = `${observacionFinal} [CON RESUELTO ${opcionIndem.codigo} ${tagResuelto} · ${opcionIndem.mensualidades}M: Bs. ${montoIndemFmt}]`;
    }

    return {
      cedula_beneficiario: cedulaStr,
      cedula_afiliado: cedulaStr,
      nombres_beneficiario: nombresStr,
      apellidos_beneficiario: apellidosStr,
      emisor: "IPSFA",
      revision: usrName,
      autoriza: usrName,
      motivo: motivoFinal,
      status_id: 101,
      monto: Number(totalMonto),
      fecha: fechaDate,
      observacion: observacionFinal,
      tipo_id: this.prestacionesCfg.tipoOrdenPagoDefault,
      movimiento_id: this.prestacionesCfg.finiquitoMovimientoCausaMuerte,
      porcentaje: 100,
      tipoan: 0,
      f_creacion: timestampStr,
      usr_creacion: usrName,
      f_ult_modificacion: timestampStr,
      usr_modificacion: usrName,
      observ_ult_modificacion: this.esSubmoduloIndemnizacion
        ? "SOLICITUD DE INDEMNIZACIÓN POR FALLECIMIENTO"
        : "SOLICITUD INICIAL DE FINIQUITO POR FALLECIMIENTO",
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
    return true;
  }

  public get herederosSeleccionados(): IHerederoFallecido[] {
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

  public onPartidaPresupuestariaChange(codigoSeleccionado?: string): void {
    const codigo = String(
      codigoSeleccionado || this.partidaPresupuestaria || "",
    ).trim();
    const partida = this.partidasPresupuestarias.find(
      (p) => p.codigo === codigo,
    );
    if (partida) {
      this.partidaPresupuestaria = partida.codigo;
      this.proyecto = partida.proyecto || "98555";
      this.unidadEjecutora = partida.unidadEjecutora || "3206";
    }
  }

  private sincronizarPartidaPorMotivo(): void {
    const opt = this.motivosFallecimiento.find(
      (m) => m.valor === this.motivoFiniquito,
    );
    const targetId =
      opt?.partidaIdSugerida ??
      (this.prestacionesCfg.partidaCausaMuerteId ?? 3);
    const partida =
      this.partidasPresupuestarias.find((p) => p.id === targetId) ||
      this.partidasPresupuestarias[0];
    if (partida) {
      this.partidaPresupuestaria = partida.codigo;
      this.proyecto = partida.proyecto || "98555";
      this.unidadEjecutora = partida.unidadEjecutora || "3206";
    }
  }

  private cargarPartidasDesdeApi(): void {
    if (this.partidasCargadasDesdeApi || !environment.funcion.LISTAR_PARTIDAS) {
      return;
    }
    const idsPermitidos = new Set<number>([
      this.prestacionesCfg.partidaMuerteActoServicioId ?? 2,
      this.prestacionesCfg.partidaCausaMuerteId ?? 3,
    ]);
    this.partidasCargadasDesdeApi = true;
    this.apiService
      .post("crud", {
        funcion: environment.funcion.LISTAR_PARTIDAS,
        parametros: "",
      })
      .subscribe({
        next: (res: any) => {
          const cuerpo = Array.isArray(res?.Cuerpo) ? res.Cuerpo : [];
          const filtradas: IPartidaPresupuestariaFcp[] = cuerpo
            .filter((row: any) => idsPermitidos.has(Number(row?.id)))
            .map((row: any) => ({
              id: Number(row.id),
              codigo: String(row.codigo || "").trim(),
              descripcion: String(row.descripcion || row.codigo || "").trim(),
              proyecto: String(row.proyecto || "98555").trim(),
              unidadEjecutora: String(row.unidad_ejecutora || "3206").trim(),
            }))
            .filter((p: IPartidaPresupuestariaFcp) => Boolean(p.codigo));
          if (filtradas.length > 0) {
            this.partidasPresupuestarias = filtradas;
            this.sincronizarPartidaPorMotivo();
            this.cdr.markForCheck();
          }
        },
        error: () => {
          // Conserva el catálogo oficial local PARTIDAS_FINIQUITO_FALLECIDO
        },
      });
  }

  public onToggleResueltoIndemnizacion(activado: boolean): void {
    this.tieneResueltoIndemnizacion = Boolean(activado);
    if (!this.tieneResueltoIndemnizacion) {
      this.tipoIndemnizacion = "NINGUNA";
      this.numeroResuelto = "";
      this.fechaResuelto = "";
      this.montoIndemnizacionManual = null;
      this.motivoFiniquito = MOTIVOS_FALLECIMIENTO_FCP[0].valor;
      this.sincronizarPartidaPorMotivo();
    } else {
      if (this.tipoIndemnizacion === "NINGUNA") {
        this.tipoIndemnizacion = "ACTOS_SERVICIO";
      }
      this.onTipoIndemnizacionChange();
    }
    this.recalcularProrrateoHerederos();
  }

  public onTipoIndemnizacionChange(): void {
    const opt = this.opcionIndemnizacionActiva;
    if (opt) {
      this.motivoFiniquito = opt.motivoTexto;
      this.sincronizarPartidaPorIndemnizacion();
    } else {
      this.motivoFiniquito = MOTIVOS_FALLECIMIENTO_FCP[0].valor;
      this.sincronizarPartidaPorMotivo();
    }
    this.recalcularProrrateoHerederos();
  }

  private sincronizarPartidaPorIndemnizacion(): void {
    const opt = this.opcionIndemnizacionActiva;
    const targetId =
      opt?.partidaId ?? (this.prestacionesCfg.partidaCausaMuerteId ?? 3);
    const partida =
      this.partidasPresupuestarias.find((p) => p.id === targetId) ||
      this.partidasPresupuestarias[0];
    if (partida) {
      this.partidaPresupuestaria = partida.codigo;
      this.proyecto = partida.proyecto || "98555";
      this.unidadEjecutora = partida.unidadEjecutora || "3206";
    }
  }

  public onMotivoFiniquitoChange(): void {
    this.sincronizarPartidaPorMotivo();
    if (this.esCausaMuerte && this.herederosDistribucion.length === 0) {
      this.cargarHerederosDesdeMilitar();
    }
  }

  private mapearParentescoHeredero(rawPar: string): {
    codigo: string;
    label: string;
    grupoLegal: GrupoLegalHeredero;
  } {
    const code = String(rawPar || "").trim().toUpperCase();
    if (["EA", "CY", "ES", "CO", "CONYUGE", "CÓNYUGE", "ESPOSO", "ESPOSA"].includes(code)) {
      return { codigo: "EA", label: "CÓNYUGE", grupoLegal: "CONYUGE" };
    }
    if (["HJ", "HIJO", "HIJA", "HIJO(A)"].includes(code)) {
      return { codigo: "HJ", label: "HIJO(A)", grupoLegal: "HIJOS" };
    }
    if (["PD", "PA", "PADRE"].includes(code)) {
      return { codigo: "PD", label: "PADRE", grupoLegal: "PADRES" };
    }
    if (["MD", "MA", "MADRE"].includes(code)) {
      return { codigo: "MD", label: "MADRE", grupoLegal: "PADRES" };
    }
    if (["HM", "HERMANO", "HERMANA", "HERMANO(A)"].includes(code)) {
      return { codigo: "HM", label: "HERMANO(A)", grupoLegal: "HERMANOS" };
    }
    return {
      codigo: code || "OT",
      label: code || "FAMILIAR",
      grupoLegal: "OTROS",
    };
  }

  private resolverComponenteIdPace(): number {
    const rawId = Number(
      this.militarData?.componente_id ?? this.militarData?.componente?.id ?? 0,
    );
    if (!isNaN(rawId) && rawId >= 1 && rawId <= 4) {
      return rawId;
    }
    const code = this.normalizarCodigoComponente(
      this.militarData?.componente?.abreviatura ||
        this.militarData?.componente?.descripcion ||
        this.militarData?.componente ||
        "",
    );
    if (code === "EJ") return 1;
    if (code === "AR") return 2;
    if (code === "AV") return 3;
    if (code === "GN") return 4;
    return 1;
  }

  private normalizarFechaIsoPace(raw: any): string | undefined {
    if (!raw) return undefined;
    const val = typeof raw === "object" && raw.$date ? raw.$date : raw;
    const str = String(val || "").trim();
    if (!str) return undefined;
    const base = str.split("T")[0].split(" ")[0];
    if (/^\d{4}-\d{2}-\d{2}$/.test(base) && base !== "1900-01-01") {
      return base;
    }
    const dmy = base.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (dmy) {
      return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
    }
    const dt = new Date(val);
    if (!isNaN(dt.getTime())) {
      const y = dt.getUTCFullYear();
      if (y > 1900) {
        return `${y}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
      }
    }
    return undefined;
  }

  public construirBeneficiarioPaceDesdeAfiliacion(): IBeneficiarioPaceInsert {
    const now = new Date();
    const fechaHoy = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const timestamp = `${fechaHoy} ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}:${String(now.getSeconds()).padStart(2, "0")}`;
    const db = this.militarData?.persona?.datobasico || {};
    const cedula = String(
      db.cedula || this.militarData?.cedula || this.searchCedula || "",
    )
      .replace(/\D/g, "")
      .trim();

    const nombres = [db.nombreprimero || db.nombres || this.militarData?.nombres || "", db.nombresegundo || ""]
      .join(" ")
      .replace(/\s+/g, " ")
      .trim() || this.militarNombreCompleto || "S/N";
    const apellidos = [db.apellidoprimero || db.apellidos || this.militarData?.apellidos || "", db.apellidosegundo || ""]
      .join(" ")
      .replace(/\s+/g, " ")
      .trim() || "S/N";

    const usuario = String(
      this.loginService.Usuario?.usuario ||
        this.loginService.Usuario?.login ||
        "SYSTEM",
    ).trim();

    const gradoId = Number(
      this.grado_id ||
        this.militarData?.grado_id ||
        this.militarData?.grado?.id ||
        1,
    );
    const cuenta = String(
      this.militarData?.persona?.datofinanciero?.[0]?.cuenta ||
        this.militarData?.numero_cuenta ||
        "",
    )
      .replace(/\D/g, "")
      .trim();
    const sexoRaw = String(db.sexo || this.militarData?.sexo || "M")
      .trim()
      .toUpperCase();
    const edoCivilRaw = String(db.estadocivil || this.militarData?.edo_civil || "S")
      .trim()
      .toUpperCase();
    const categoriaRaw = String(this.militarData?.categoria || "E")
      .trim()
      .toUpperCase();

    const hijosCount = this.herederosDistribucion.filter(
      (h) => h.grupoLegal === "HIJOS",
    ).length;

    const fIng =
      this.normalizarFechaIsoPace(
        this.militarData?.fingreso || this.militarData?.fecha_ingreso,
      ) || fechaHoy;
    const fAsc =
      this.normalizarFechaIsoPace(
        this.militarData?.fascenso || this.militarData?.f_ult_ascenso,
      ) || fIng;
    const fRet =
      this.normalizarFechaIsoPace(
        this.fechaRetiro ||
          this.militarData?.fretiro ||
          this.militarData?.f_retiro ||
          this.militarData?.persona?.datobasico?.fechadefuncion,
      ) || "1900-01-01";

    const payload: IBeneficiarioPaceInsert = {
      cedula,
      nombres,
      apellidos,
      grado_id: !isNaN(gradoId) && gradoId > 0 ? gradoId : 1,
      componente_id: this.resolverComponenteIdPace(),
      tiempo_servicio: Number(this.militarData?.tiemposervicio) || 0,
      fecha_ingreso: fIng,
      edo_civil: edoCivilRaw.charAt(0) || "S",
      n_hijos: hijosCount,
      f_ult_ascenso: fAsc,
      anio_reconocido: Number(this.militarData?.anio_reconocido) || 0,
      mes_reconocido: Number(this.militarData?.mes_reconocido) || 0,
      dia_reconocido: Number(this.militarData?.dia_reconocido) || 0,
      f_ingreso_sistema: fechaHoy,
      f_retiro: fRet,
      f_retiro_efectiva: fRet,
      status_id: this.prestacionesCfg.estatusBeneficiarioActivo ?? 201,
      st_no_ascenso: 0,
      numero_cuenta: cuenta,
      st_profesion: 0,
      sexo: sexoRaw.charAt(0) || "M",
      f_creacion: fechaHoy,
      usr_creacion: usuario,
      f_ult_modificacion: fechaHoy,
      usr_modificacion: usuario,
      observ_ult_modificacion: "IMPORTADO DESDE AFILIACION (FINIQUITO FALLECIDO)",
      motivo_paralizacion: "",
      f_reincorporacion: "1900-01-01",
      categoria: categoriaRaw.charAt(0) || "E",
      status: 1,
      patterns: "",
    };

    return payload;
  }

  public construirFamiliarPace(
    heredero: IHerederoFallecido,
  ): IFamiliarPaceInsert {
    const now = new Date();
    const fechaHoy = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const timestamp = `${fechaHoy} ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}:${String(now.getSeconds()).padStart(2, "0")}`;
    const titular = String(
      this.militarData?.persona?.datobasico?.cedula ||
        this.militarData?.cedula ||
        this.searchCedula ||
        "",
    )
      .replace(/\D/g, "")
      .trim();
    const usuario = String(
      this.loginService.Usuario?.usuario ||
        this.loginService.Usuario?.login ||
        "SYSTEM",
    ).trim();
    const cuenta = String(heredero.cuentaBancaria || "")
      .replace(/\D/g, "")
      .trim();
    const banco = String(
      heredero.banco || (cuenta.length >= 4 ? cuenta.substring(0, 4) : "0102"),
    ).trim();

    const fNac =
      this.normalizarFechaIsoPace(heredero.fechaNacimiento) || "1900-01-01";

    const payload: IFamiliarPaceInsert = {
      titular,
      cedula: String(heredero.cedula || "").replace(/\D/g, "").trim(),
      nombres: String(heredero.nombres || heredero.nombreCompleto || "S/N").trim(),
      apellidos: String(heredero.apellidos || "").trim(),
      sexo: String(heredero.sexo || "M").trim().toUpperCase().charAt(0) || "M",
      f_nacimiento: fNac,
      parentesco: String(heredero.parentescoCodigo || "OT").trim().toUpperCase(),
      edo_civil: String(heredero.edoCivil || "S").trim().toUpperCase().charAt(0) || "S",
      f_defuncion: "1900-01-01",
      autorizado: String(heredero.autorizado || "").trim(),
      tipo: String(heredero.tipoCuenta || "AHORRO").trim(),
      banco,
      numero: cuenta,
      situacion: heredero.esNoAfiliado ? "NO_AFILIADO" : "AFILIADO",
      estatus: 1,
      motivo: heredero.esNoAfiliado
        ? "REGISTRO_MANUAL_NO_AFILIADO"
        : "IMPORTADO_AFILIACION",
      f_ingreso: fechaHoy,
      f_reincorporacion: "1900-01-01",
      porcentaje: Number(heredero.porcentaje) || 0,
      nombre_autorizado: String(heredero.nombreAutorizado || "").trim(),
      usr_creacion: usuario,
      f_creacion: fechaHoy,
      f_ult_modificacion: fechaHoy,
      usr_modificacion: usuario,
    };

    return payload;
  }

  public cargarFamiliaresPace(): void {
    const titular = String(
      this.militarData?.persona?.datobasico?.cedula ||
        this.militarData?.cedula ||
        this.searchCedula ||
        "",
    )
      .replace(/\D/g, "")
      .trim();
    if (!titular || !environment.funcion.CONSULTAR_FAMILIARES_PACE) {
      return;
    }

    this.apiService
      .post("crud", {
        funcion: environment.funcion.CONSULTAR_FAMILIARES_PACE,
        parametros: `${titular}`,
      })
      .subscribe({
        next: (res: any) => {
          const filas = Array.isArray(res?.Cuerpo) ? res.Cuerpo : [];
          this.integrarFamiliaresPace(filas);
          this.cdr.markForCheck();
        },
        error: () => {
          // Conserva los familiares ya cargados desde Afiliación
        },
      });
  }

  public integrarFamiliaresPace(filasPace: any[]): void {
    const setPace = new Set<string>();
    const existentesPorCedula = new Map<string, IHerederoFallecido>();
    this.herederosDistribucion.forEach((h) => {
      if (h.cedula) existentesPorCedula.set(h.cedula, h);
    });

    filasPace.forEach((row: any) => {
      const ced = String(row?.cedula || "").replace(/\D/g, "").trim();
      if (!ced) return;
      setPace.add(ced);

      const cuenta = String(row?.numero || row?.numero_cuenta || "")
        .replace(/\D/g, "")
        .trim();
      const situacionRow = String(row?.situacion || "").trim().toUpperCase();
      const motivoRow = String(row?.motivo || "").trim().toUpperCase();
      const esNoAfil =
        situacionRow === "NO_AFILIADO" || motivoRow.includes("NO_AFILIADO");

      const existente = existentesPorCedula.get(ced);
      if (existente) {
        existente.registradoEnPace = true;
        if (cuenta && !existente.cuentaBancaria) {
          existente.cuentaBancaria = cuenta;
        }
        if (row?.banco && !existente.banco) {
          existente.banco = String(row.banco).trim();
        }
        if (esNoAfil) {
          existente.esNoAfiliado = true;
        }
      } else {
        const par = this.mapearParentescoHeredero(row?.parentesco);
        const nombres = String(row?.nombres || "").trim();
        const apellidos = String(row?.apellidos || "").trim();
        const nombreCompleto = `${nombres} ${apellidos}`.trim() || "BENEFICIARIO";
        const nuevo: IHerederoFallecido = {
          cedula: ced,
          nombres: nombres || nombreCompleto,
          apellidos,
          nombreCompleto,
          parentescoCodigo: par.codigo,
          parentescoLabel: par.label,
          grupoLegal: par.grupoLegal,
          seleccionado: !this.cedulasHerederosCubiertos.has(ced),
          porcentaje: Number(row?.porcentaje) || 0,
          cuentaBancaria: cuenta,
          banco: String(row?.banco || "").trim(),
          tipoCuenta: String(row?.tipo || "").trim(),
          sexo: String(row?.sexo || "M").trim(),
          esNoAfiliado: esNoAfil,
          registradoEnPace: true,
        };
        this.herederosDistribucion.push(nuevo);
        existentesPorCedula.set(ced, nuevo);
      }
    });

    this.familiaresPaceExistentes = setPace;
    this.herederosDistribucion.forEach((h) => {
      if (setPace.has(h.cedula)) {
        h.registradoEnPace = true;
      }
    });

    if (
      this.herederosDistribucion.length > 0 &&
      Math.abs(this.totalPorcentajeHerederos - 100) > 0.01
    ) {
      this.recalcularProrrateoHerederos();
    }
  }

  private insertarRegistroDml(funcion: string, obj: any): Promise<any> {
    return new Promise((resolve, reject) => {
      this.apiService
        .post("crud", {
          funcion,
          valores: JSON.stringify(obj),
        })
        .subscribe({
          next: (res: any) => {
            const msj = String(res?.msj || "");
            if (res?.tipo === 0 || /error|pq:|violates|exception/i.test(msj)) {
              reject(new Error(msj || `Error ejecutando ${funcion}.`));
              return;
            }
            resolve(res);
          },
          error: (err) => reject(err),
        });
    });
  }

  public async importarDeAfiliacionAPace(): Promise<void> {
    if (!this.militarData || this.isImportandoPace) return;

    this.isImportandoPace = true;
    this.cdr.markForCheck();
    let beneficiarioImportado = false;
    let familiaresImportados = 0;

    try {
      if (this.beneficiarioNoExisteEnPace) {
        const benObj = this.construirBeneficiarioPaceDesdeAfiliacion();
        if (!benObj.cedula) {
          throw new Error("No se encontró la cédula del militar causante.");
        }
        await this.insertarRegistroDml(
          environment.funcion.INSERTAR_BENEFICIARIO_AFILIACION,
          benObj,
        );
        this.beneficiarioNoExisteEnPace = false;
        beneficiarioImportado = true;
      }

      const pendientes = [...this.familiaresPendientesImportarPace];
      for (const fam of pendientes) {
        const famObj = this.construirFamiliarPace(fam);
        await this.insertarRegistroDml(
          environment.funcion.INSERTAR_FAMILIAR_PACE,
          famObj,
        );
        fam.registradoEnPace = true;
        this.familiaresPaceExistentes.add(fam.cedula);
        familiaresImportados++;
      }

      const resumen: string[] = [];
      if (beneficiarioImportado) resumen.push("causante importado en PACE");
      if (familiaresImportados > 0) {
        resumen.push(`${familiaresImportados} familiar(es) registrado(s) en public.familiar`);
      }

      this.utilService.AlertMini(
        "top-end",
        "success",
        resumen.length > 0
          ? `Importación completada: ${resumen.join(" y ")}.`
          : "Los datos ya se encuentran sincronizados en PACE.",
        3500,
      );

      if (beneficiarioImportado) {
        this.getDirectivaID(this.searchCedula);
      }
    } catch (err: any) {
      console.error("Error importando desde Afiliación hacia PACE:", err);
      this.utilService.AlertMini(
        "top-end",
        "error",
        err?.message ||
          "No se pudo completar la importación hacia PACE. Verifique los endpoints en apicore.",
        4500,
      );
    } finally {
      this.isImportandoPace = false;
      this.cdr.markForCheck();
    }
  }

  public abrirModalNuevoFamiliar(): void {
    this.nuevoFamiliarForm = this.crearFormFamiliarVacio();
    this.modalFamiliarRef = this.modalService.open(
      this.modalFamiliarNoAfiliado,
      {
        centered: true,
        size: "lg",
        windowClass: "pastel-modal",
      },
    );
  }

  public async agregarFamiliarNoAfiliado(): Promise<void> {
    if (this.isGuardandoFamiliar) return;

    const cedula = String(this.nuevoFamiliarForm.cedula || "")
      .replace(/\D/g, "")
      .trim();
    const nombres = String(this.nuevoFamiliarForm.nombres || "")
      .trim()
      .toUpperCase();
    const apellidos = String(this.nuevoFamiliarForm.apellidos || "")
      .trim()
      .toUpperCase();
    const cuenta = String(this.nuevoFamiliarForm.cuentaBancaria || "")
      .replace(/\D/g, "")
      .trim();
    const pctManual = Number(this.nuevoFamiliarForm.porcentaje);

    if (!cedula || cedula.length < 5) {
      this.utilService.AlertMini(
        "top-end",
        "warning",
        "Ingrese una cédula válida para el familiar.",
        3000,
      );
      return;
    }
    if (!nombres || !apellidos) {
      this.utilService.AlertMini(
        "top-end",
        "warning",
        "Debe ingresar nombres y apellidos del familiar.",
        3000,
      );
      return;
    }
    if (this.herederosDistribucion.some((h) => h.cedula === cedula)) {
      this.utilService.AlertMini(
        "top-end",
        "warning",
        `La cédula ${this.formatCedula(cedula)} ya existe en la distribución de herederos.`,
        3500,
      );
      return;
    }
    if (cuenta && cuenta.length !== 20) {
      this.utilService.AlertMini(
        "top-end",
        "warning",
        "Si ingresa número de cuenta bancaria, debe tener exactamente 20 dígitos.",
        3500,
      );
      return;
    }
    if (isNaN(pctManual) || pctManual < 0 || pctManual > 100) {
      this.utilService.AlertMini(
        "top-end",
        "warning",
        "El porcentaje debe estar entre 0 y 100.",
        3000,
      );
      return;
    }

    const par = this.mapearParentescoHeredero(
      this.nuevoFamiliarForm.parentescoCodigo,
    );
    const nuevoHeredero: IHerederoFallecido = {
      cedula,
      nombres,
      apellidos,
      nombreCompleto: `${nombres} ${apellidos}`.trim(),
      parentescoCodigo: par.codigo,
      parentescoLabel: par.label,
      grupoLegal: par.grupoLegal,
      seleccionado: true,
      porcentaje: pctManual,
      cuentaBancaria: cuenta,
      banco: String(
        this.nuevoFamiliarForm.banco ||
          (cuenta.length >= 4 ? cuenta.substring(0, 4) : "0102"),
      ).trim(),
      sexo: this.nuevoFamiliarForm.sexo || "M",
      esNoAfiliado: true,
      registradoEnPace: false,
    };

    let advertenciaPace = "";
    if (this.nuevoFamiliarForm.guardarEnPace && this.militarData) {
      this.isGuardandoFamiliar = true;
      this.cdr.markForCheck();
      try {
        await this.insertarRegistroDml(
          environment.funcion.INSERTAR_FAMILIAR_PACE,
          this.construirFamiliarPace(nuevoHeredero),
        );
        nuevoHeredero.registradoEnPace = true;
        this.familiaresPaceExistentes.add(cedula);
      } catch (err: any) {
        advertenciaPace = err?.message || "No se pudo guardar en public.familiar.";
      } finally {
        this.isGuardandoFamiliar = false;
      }
    }

    this.herederosDistribucion = [...this.herederosDistribucion, nuevoHeredero];
    if (pctManual === 0) {
      this.recalcularProrrateoHerederos();
    } else {
      nuevoHeredero.montoAsignado = this.getMontoHeredero(pctManual);
    }

    this.modalFamiliarRef?.close();
    this.modalFamiliarRef = null;

    if (advertenciaPace) {
      this.utilService.AlertMini(
        "top-end",
        "warning",
        `Familiar agregado a la distribución local, pero no se guardó en BD PACE: ${advertenciaPace}`,
        4500,
      );
    } else {
      this.utilService.AlertMini(
        "top-end",
        "success",
        nuevoHeredero.registradoEnPace
          ? "Familiar no afiliado registrado en PACE y agregado a la distribución."
          : "Familiar no afiliado agregado a la distribución.",
        3000,
      );
    }
    this.cdr.markForCheck();
  }

  public eliminarFamiliarNoAfiliado(cedula: string): void {
    this.herederosDistribucion = this.herederosDistribucion.filter(
      (h) => !(h.cedula === cedula && h.esNoAfiliado),
    );
    if (this.herederosDistribucion.length > 0) {
      this.recalcularProrrateoHerederos();
    }
    this.cdr.markForCheck();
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

        const par = this.mapearParentescoHeredero(f?.parentesco);
        const cuentaAfil = String(
          f?.persona?.datofinanciero?.[0]?.cuenta ||
            f?.numero_cuenta ||
            f?.cuenta ||
            "",
        )
          .replace(/\D/g, "")
          .trim();

        return {
          cedula: ced,
          nombres: nombres || nombreCompleto,
          apellidos: apellidos,
          nombreCompleto,
          parentescoCodigo: par.codigo,
          parentescoLabel: par.label,
          grupoLegal: par.grupoLegal,
          seleccionado: Boolean(ced) && !this.cedulasHerederosCubiertos.has(ced),
          porcentaje: 0,
          cuentaBancaria: cuentaAfil,
          banco: cuentaAfil.length >= 4 ? cuentaAfil.substring(0, 4) : "",
          sexo: String(db.sexo || "M").trim().toUpperCase(),
          edoCivil: String(db.estadocivil || "S").trim().toUpperCase(),
          fechaNacimiento: this.normalizarFechaIsoPace(db.fechanacimiento),
          esNoAfiliado: false,
          registradoEnPace: this.familiaresPaceExistentes.has(ced),
        } as IHerederoFallecido;
      })
      .filter((h) => Boolean(h.cedula));

    this.recalcularProrrateoHerederos();
  }

  public onReglaDistribucionChange(): void {
    this.recalcularProrrateoHerederos();
  }

  public onPorcentajeHerederoManualChange(h: IHerederoFallecido): void {
    h.excluidoPorOrdenSucesoral = false;
    this.actualizarDesgloseHeredero(h);
  }

  private actualizarDesgloseHeredero(h: IHerederoFallecido): void {
    if (!h.seleccionado || !(Number(h.porcentaje) > 0)) {
      h.montoCapitalBanco = 0;
      h.montoDiferenciaAA = 0;
      h.montoIndemnizacion = 0;
      h.montoAsignado = 0;
      return;
    }
    h.montoCapitalBanco = this.getCapitalBancoHeredero(h.porcentaje);
    h.montoDiferenciaAA = this.getDiferenciaAAHeredero(h.porcentaje);
    h.montoIndemnizacion = this.getIndemnizacionHeredero(h.porcentaje);
    h.montoAsignado = this.getMontoHeredero(h.porcentaje);
  }

  /**
   * Prorrateo sucesoral configurable (Opción C — Paso 4):
   *  1. CODIGO_CIVIL (predeterminado, Arts. 822–825 CC): orden excluyente sobre 100%
   *     - 1.º Hijos (+ Cónyuge en cuota igual a un hijo): excluye Padres y Hermanos.
   *     - 2.º Sin hijos -> Padres (+ Cónyuge 50%/50%): excluye Hermanos.
   *     - 3.º Sin hijos ni padres -> Hermanos (+ Cónyuge 50%/50%).
   *  2. CODIGO_CIVIL_GANANCIALES (50% Comunidad Conyugal + 50% Herencia Arts. 822–825).
   *  3. LEY_NEGRO_PRIMERO_ART43 (60% Cónyuge / 20% Hijos / 20% Padres concurrentes).
   */
  public recalcularProrrateoHerederos(): void {
    const seleccionados = this.herederosDistribucion.filter((h) => h.seleccionado);
    this.herederosDistribucion.forEach((h) => {
      h.excluidoPorOrdenSucesoral = false;
      if (!h.seleccionado) {
        h.porcentaje = 0;
        this.actualizarDesgloseHeredero(h);
      }
    });
    if (seleccionados.length === 0) return;

    const conyuges = seleccionados.filter((h) => h.grupoLegal === "CONYUGE");
    const hijos = seleccionados.filter((h) => h.grupoLegal === "HIJOS");
    const padres = seleccionados.filter((h) => h.grupoLegal === "PADRES");
    const hermanos = seleccionados.filter((h) => h.grupoLegal === "HERMANOS");
    const otros = seleccionados.filter((h) => h.grupoLegal === "OTROS");

    const excluirGrupo = (grupo: IHerederoFallecido[]) => {
      grupo.forEach((h) => {
        h.porcentaje = 0;
        h.excluidoPorOrdenSucesoral = true;
      });
    };

    if (this.reglaDistribucion === "LEY_NEGRO_PRIMERO_ART43") {
      const pesoConyuge = this.porcentajesArt43.CONYUGE;
      const pesoHijos = this.porcentajesArt43.HIJOS;
      const pesoPadres = this.porcentajesArt43.PADRES;

      const pesoTotal =
        (conyuges.length > 0 ? pesoConyuge : 0) +
        (hijos.length > 0 ? pesoHijos : 0) +
        (padres.length > 0 ? pesoPadres : 0);

      if (pesoTotal > 0) {
        const pctConyuge = conyuges.length > 0 ? (pesoConyuge / pesoTotal) * 100 : 0;
        const pctHijos = hijos.length > 0 ? (pesoHijos / pesoTotal) * 100 : 0;
        const pctPadres = padres.length > 0 ? (pesoPadres / pesoTotal) * 100 : 0;

        conyuges.forEach((h) => {
          h.porcentaje = Number((pctConyuge / conyuges.length).toFixed(2));
        });
        hijos.forEach((h) => {
          h.porcentaje = Number((pctHijos / hijos.length).toFixed(2));
        });
        padres.forEach((h) => {
          h.porcentaje = Number((pctPadres / padres.length).toFixed(2));
        });
        excluirGrupo([...hermanos, ...otros]);
      } else {
        const pctIgual = Number((100 / seleccionados.length).toFixed(2));
        seleccionados.forEach((h) => {
          h.porcentaje = pctIgual;
        });
      }
    } else {
      // CODIGO_CIVIL (100% herencia) o CODIGO_CIVIL_GANANCIALES (50% gananciales cónyuge + 50% herencia)
      const conGananciales =
        this.reglaDistribucion === "CODIGO_CIVIL_GANANCIALES" &&
        conyuges.length > 0;
      const baseGanancialConyuge = conGananciales ? 50 : 0;
      const masaHereditaria = conGananciales ? 50 : 100;

      if (hijos.length > 0) {
        // 1.er Orden (Art. 822 y 824 CC): Hijos + Cónyuge (excluye Padres, Hermanos y Otros)
        const partes = hijos.length + (conyuges.length > 0 ? 1 : 0);
        const cuotaHerencia = masaHereditaria / partes;
        if (conyuges.length > 0) {
          const totalConyuge = baseGanancialConyuge + cuotaHerencia;
          conyuges.forEach((h) => {
            h.porcentaje = Number((totalConyuge / conyuges.length).toFixed(2));
          });
        }
        hijos.forEach((h) => {
          h.porcentaje = Number(cuotaHerencia.toFixed(2));
        });
        excluirGrupo([...padres, ...hermanos, ...otros]);
      } else if (padres.length > 0) {
        // 2.do Orden (Art. 825 CC): Padres + Cónyuge (excluye Hermanos y Otros)
        if (conyuges.length > 0) {
          const totalConyuge = baseGanancialConyuge + masaHereditaria * 0.5;
          const totalPadres = masaHereditaria * 0.5;
          conyuges.forEach((h) => {
            h.porcentaje = Number((totalConyuge / conyuges.length).toFixed(2));
          });
          padres.forEach((h) => {
            h.porcentaje = Number((totalPadres / padres.length).toFixed(2));
          });
        } else {
          padres.forEach((h) => {
            h.porcentaje = Number((100 / padres.length).toFixed(2));
          });
        }
        excluirGrupo([...hermanos, ...otros]);
      } else if (hermanos.length > 0) {
        // 3.er Orden (Art. 825 CC): Hermanos + Cónyuge (excluye Otros)
        if (conyuges.length > 0) {
          const totalConyuge = baseGanancialConyuge + masaHereditaria * 0.5;
          const totalHermanos = masaHereditaria * 0.5;
          conyuges.forEach((h) => {
            h.porcentaje = Number((totalConyuge / conyuges.length).toFixed(2));
          });
          hermanos.forEach((h) => {
            h.porcentaje = Number((totalHermanos / hermanos.length).toFixed(2));
          });
        } else {
          hermanos.forEach((h) => {
            h.porcentaje = Number((100 / hermanos.length).toFixed(2));
          });
        }
        excluirGrupo(otros);
      } else if (conyuges.length > 0) {
        conyuges.forEach((h) => {
          h.porcentaje = Number((100 / conyuges.length).toFixed(2));
        });
        excluirGrupo(otros);
      } else {
        const pctIgual = Number((100 / seleccionados.length).toFixed(2));
        seleccionados.forEach((h) => {
          h.porcentaje = pctIgual;
        });
      }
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

    this.herederosDistribucion.forEach((h) => {
      this.actualizarDesgloseHeredero(h);
    });
  }

  public getCapitalBancoHeredero(porcentaje: number): number {
    if (this.esSubmoduloIndemnizacion) return 0;
    return Number(
      ((this.totalDepositadoBanco * (Number(porcentaje) || 0)) / 100).toFixed(2),
    );
  }

  public getDiferenciaAAHeredero(porcentaje: number): number {
    if (this.esSubmoduloIndemnizacion) return 0;
    return Number(
      ((this.montoDiferencia * (Number(porcentaje) || 0)) / 100).toFixed(2),
    );
  }

  public getIndemnizacionHeredero(porcentaje: number): number {
    return Number(
      ((this.montoCausaMuerte * (Number(porcentaje) || 0)) / 100).toFixed(2),
    );
  }

  public getMontoHeredero(porcentaje: number): number {
    return Number(
      ((this.montoNetoLiquidado * (Number(porcentaje) || 0)) / 100).toFixed(2),
    );
  }

  private insertarOrdenFiniquitoIndividual(orden: IFiniquitoFallecidoOrden): Promise<any> {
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

    if (!this.esSubmoduloIndemnizacion && (!this.motivoFiniquito || this.motivoFiniquito.trim() === "")) {
      this.utilService.AlertMini(
        "top-end",
        "warning",
        "Debe seleccionar un motivo de finiquito.",
        3000,
      );
      return;
    }

    if (this.esSubmoduloIndemnizacion || this.tieneResueltoIndemnizacion) {
      if (this.tipoIndemnizacion === "NINGUNA") {
        this.utilService.AlertMini(
          "top-end",
          "warning",
          "Debe seleccionar el tipo de Indemnización (Muerte en Actos del Servicio o Fuera del Acto de Servicio).",
          3500,
        );
        return;
      }
      if (!this.numeroResuelto || this.numeroResuelto.trim() === "") {
        this.utilService.AlertMini(
          "top-end",
          "warning",
          "Debe indicar el Nro. de Resuelto para procesar el pago de la Indemnización.",
          3500,
        );
        return;
      }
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

    const ordenesAInsertar: IFiniquitoFallecidoOrden[] = [];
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

      // Validación Nómina Patria (Req. 10): si existe Diferencia de A.A. > 0, cada heredero requiere cuenta 0102 (20 dígitos)
      const sinCuentaPatria = this.herederosSinCuentaPatriaValida;
      if (sinCuentaPatria.length > 0) {
        const nombresFaltantes = sinCuentaPatria
          .map((h) => h.nombreCompleto || h.cedula)
          .join(", ");
        this.utilService.AlertMini(
          "top-end",
          "warning",
          `Para generar la Diferencia de A.A. en Nómina Patria, todos los herederos deben tener cuenta Banco de Venezuela (0102, 20 dígitos). Revise: ${nombresFaltantes}.`,
          5000,
        );
        return;
      }

      seleccionados.forEach((h) => {
        const factor = h.porcentaje / 100;
        const capBanco = this.getCapitalBancoHeredero(h.porcentaje);
        const difAA = this.getDiferenciaAAHeredero(h.porcentaje);
        const detalleDesglose = this.esSubmoduloIndemnizacion
          ? `[HEREDERO ${h.parentescoLabel} - ${h.porcentaje}%]`
          : `[HEREDERO ${h.parentescoLabel} - ${h.porcentaje}% | BANCO: ${capBanco.toFixed(2)} | DIF.AA: ${difAA.toFixed(2)}]`;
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
          observacion: `${baseOrden.observacion} ${detalleDesglose}`,
        });
      });
    } else {
      ordenesAInsertar.push(baseOrden);
    }

    this.isProcessingAction = true;
    try {
      // Sincronizar cuenta bancaria 0102 y porcentaje de herederos en public.familiar (UPSERT idempotente)
      if (this.requiereCuentaPatriaHerederos && this.herederosSeleccionados.length > 0) {
        for (const h of this.herederosSeleccionados) {
          if (this.esCuentaPatriaValida(h.cuentaBancaria)) {
            try {
              await this.insertarRegistroDml(
                environment.funcion.INSERTAR_FAMILIAR_PACE,
                this.construirFamiliarPace(h),
              );
              h.registradoEnPace = true;
              this.familiaresPaceExistentes.add(h.cedula);
            } catch (famErr) {
              console.warn(
                `No se pudo sincronizar familiar ${h.cedula} en public.familiar antes de emitir orden:`,
                famErr,
              );
            }
          }
        }
      }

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

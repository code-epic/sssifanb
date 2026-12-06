import {
  Component,
  OnInit,
  OnDestroy,
  TemplateRef,
  ViewChild,
  ChangeDetectorRef,
} from "@angular/core";
import { Subscription } from "rxjs";
import { ApiService } from "src/app/core/services/api.service";
import { LayoutService } from "src/app/core/services/layout/layout.service";
import { DynamicTableConfig } from "src/app/shared/components/dynamic-table/dynamic-table.component";
import { BaseWorkflowClass } from "src/app/shared/classes/base-workflow.class";
import { NgbModal } from "@ng-bootstrap/ng-bootstrap";
import { PrestacionesSharedService } from "src/app/core/services/prestaciones/prestaciones-shared.service";
import { LoginService } from "src/app/core/services/login/login.service";
import { UtilService } from "src/app/core/services/util/util.service";
import { environment } from "src/environments/environment";
import { IAPICore } from "src/app/core/models/api/api-model";
import {
  CATALOGO_ESTADOS_VENEZUELA,
  ICatalogoItem,
  IEstadoVenezuela,
  IMedidaJudicial,
  IMedidaJudicialForm,
  MOTIVOS_JUDICIALES_FALLBACK,
  ModalidadCalculoMedida,
} from "src/app/core/models/prestaciones/medida-judicial.model";

export interface ICambioEstatusConfig {
  nuevoEstatus: string;
  accionNombre: string;
  titulo: string;
  descripcion: string;
  textoBoton: string;
  tono: "teal" | "amber" | "red" | "emerald";
  icono: string;
}

@Component({
  selector: "app-prest-judiciales",
  templateUrl: "./judiciales.component.html",
  styleUrls: ["./judiciales.component.scss"],
})
export class JudicialesComponent
  extends BaseWorkflowClass
  implements OnInit, OnDestroy
{
  @ViewChild("modalSolicitar") modalSolicitar!: TemplateRef<any>;
  @ViewChild("modalAprobar") modalAprobar!: TemplateRef<any>;
  @ViewChild("modalCambioEstatus") modalCambioEstatus!: TemplateRef<any>;
  @ViewChild("modalDetalle") modalDetalle!: TemplateRef<any>;
  @ViewChild("modalCSV") modalCSV!: TemplateRef<any>;
  @ViewChild("modalExito") modalExito!: TemplateRef<any>;

  private readonly prestacionesCfg = environment.prestaciones;
  public readonly STATUS_ACTIVO = String(
    this.prestacionesCfg?.medidaEstatusActivo ?? 220,
  );
  public readonly STATUS_INACTIVO = String(
    this.prestacionesCfg?.medidaEstatusInactivo ?? 221,
  );
  public readonly STATUS_SUSPENDIDA = String(
    this.prestacionesCfg?.medidaEstatusSuspendida ?? 222,
  );
  public readonly STATUS_EJECUTADA = String(
    this.prestacionesCfg?.medidaEstatusEjecutada ?? 223,
  );

  public isNewRecordView: boolean = false;
  public searchCedula: string = "";
  public militarData: any = null;
  public selectedRecord: any = null;
  public currentModalStep: number = 1;
  public isLoadingData: boolean = false;
  public isTableLoading: boolean = false;
  public allSelected: boolean = false;
  public isSearching: boolean = false;
  public isSavingMedida: boolean = false;
  public isProcessingAction: boolean = false;
  public isCloneMode: boolean = false;
  public lastSearchedCedula: string = "";

  // Cálculos PACE del militar seleccionado
  public calculosData: any = null;
  public isLoadingCalculos: boolean = false;
  private calculosSub?: Subscription;

  // Catálogos (Motivos Sandra + Geografía Venezuela)
  public lstMotivos: any[] = [];
  public readonly estadosCatalogo: IEstadoVenezuela[] =
    CATALOGO_ESTADOS_VENEZUELA;
  public modalidadCalculo: ModalidadCalculoMedida = "PORCENTAJE";
  public valorUTReferencia: number = 0;

  // Confirmación de cambio de estatus unificada
  public cambioEstatusCfg: ICambioEstatusConfig | null = null;
  public medidasMismaFechaCount: number = 1;

  private masterData: any[] = [];
  private currentSearchTerm: string = "";

  // --- CONFIG: Tabla Principal ---
  public mainTableConfig: DynamicTableConfig = {
    selectable: false,
    rowClickable: true,
    showPagination: true,
    pageSize: 10,
    hoverActions: false,
    tableClass: "mailbox-table w-100 mb-0 table-horizontal-scroll",
    containerClass: "p-0 border-0 shadow-none table-scroll-container",
    columns: [
      {
        key: "titularFormat",
        header: "Titular (Militar)",
        type: "html",
        align: "left",
        width: "225px",
        cssClass: "px-2 py-1 align-middle",
      },
      {
        key: "beneficiarioFormat",
        header: "Beneficiario / C.I.",
        type: "html",
        align: "left",
        width: "205px",
        cssClass: "px-2 py-1 align-middle",
      },
      {
        key: "documentoFormat",
        header: "Medida / Oficio / Exp.",
        type: "html",
        align: "left",
        width: "195px",
        cssClass: "px-2 py-1 align-middle",
      },
      {
        key: "fechaDoc",
        header: "Fecha Doc.",
        type: "text",
        align: "center",
        width: "100px",
        cssClass: "text-muted align-middle text-nowrap",
      },
      {
        key: "montoFormat",
        header: "Monto Total (Bs)",
        type: "html",
        align: "right",
        width: "130px",
        cssClass: "align-middle pr-3 text-nowrap",
      },
      {
        key: "estatusFormat",
        header: "Estatus",
        type: "html",
        align: "center",
        width: "130px",
        cssClass: "align-middle text-nowrap",
      },
    ],
    actions: [],
  };

  public mainTableData: any[] = [];

  // --- CONFIG: Tabla Historial (Vista Registro) ---
  public historyTableConfig: DynamicTableConfig = {
    selectable: false,
    rowClickable: true,
    showPagination: true,
    pageSize: 5,
    hoverActions: false,
    tableClass: "mailbox-table w-100 table-horizontal-scroll",
    containerClass: "p-0 border-0 shadow-none rounded-20 table-scroll-container",
    columns: [
      {
        key: "documentoFormat",
        header: "Medida / Oficio / Exp.",
        type: "html",
        align: "left",
        width: "190px",
        cssClass: "px-2 py-1 align-middle",
      },
      {
        key: "beneficiarioFormat",
        header: "Beneficiario / C.I.",
        type: "html",
        align: "left",
        width: "190px",
        cssClass: "px-2 py-1 align-middle",
      },
      {
        key: "institucion",
        header: "Tribunal / Institución",
        type: "text",
        align: "left",
        width: "150px",
        cssClass: "align-middle text-truncate small text-muted",
      },
      {
        key: "calculoFormat",
        header: "Cálculo",
        type: "html",
        align: "center",
        width: "85px",
        cssClass: "align-middle text-center",
      },
      {
        key: "montoFormat",
        header: "Monto (Bs)",
        type: "html",
        align: "right",
        width: "120px",
        cssClass: "align-middle pr-2 text-nowrap",
      },
      {
        key: "fecha",
        header: "Fecha Doc.",
        type: "text",
        align: "center",
        width: "95px",
        cssClass: "text-muted align-middle text-nowrap",
      },
      {
        key: "estatusFormat",
        header: "Estatus",
        type: "html",
        align: "center",
        width: "120px",
        cssClass: "align-middle text-nowrap",
      },
    ],
    actions: [
      {
        name: "ver",
        icon: "fa-eye",
        tooltip: "Ver Detalle",
        buttonClass: "btn-circular btn-info-soft shadow-sm ml-1",
      },
      {
        name: "clonar",
        icon: "fa-copy",
        tooltip: "Nueva Medida basada en esta",
        buttonClass: "btn-circular btn-teal-soft shadow-sm ml-1",
      },
    ],
  };

  public historyTableData: any[] = [];
  public lstMedidas: any[] = [];
  public medidaForm: IMedidaJudicialForm = {};
  public xAPI: IAPICore = {} as IAPICore;
  public fechaDesde: string = "";
  public fechaHasta: string = "";
  public lstMedidasID: any[] = [];
  public filtroTipo: string = "TODOS";

  constructor(
    protected override apiService: ApiService,
    protected override layoutService: LayoutService,
    private modalService: NgbModal,
    private prestacionesService: PrestacionesSharedService,
    private loginService: LoginService,
    private utilService: UtilService,
    private cdr: ChangeDetectorRef,
  ) {
    super(
      apiService,
      layoutService,
      "Principal / Prestaciones: Medidas Judiciales",
    );
  }

  protected override onInitExtension(): void {
    const today = new Date();
    this.fechaDesde = `${today.getFullYear()}-01-01`;
    this.fechaHasta = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

    this.workflowTabs = [
      { id: this.STATUS_ACTIVO, nombre: "ACTIVO" },
      { id: this.STATUS_INACTIVO, nombre: "INACTIVO" },
      { id: this.STATUS_SUSPENDIDA, nombre: "SUSPENDIDA" },
      { id: this.STATUS_EJECUTADA, nombre: "EJECUTADA / PAGADA" },
    ];
    this.currentTabId = this.STATUS_ACTIVO;
    this.isLoadingData = false;

    this.calculosSub = this.prestacionesService.calculos$.subscribe((data) => {
      if (data) {
        this.calculosData = data;
        this.isLoadingCalculos = false;
        const ut = Number(
          data?.base?.unidad_tributaria ?? data?.unidad_tributaria ?? 0,
        );
        if (ut > 0) {
          this.valorUTReferencia = ut;
        }
        this.cdr.markForCheck();
      }
    });

    this.getMotivosJudiciales();
    this.loadData();
  }

  ngOnDestroy(): void {
    if (this.calculosSub) {
      this.calculosSub.unsubscribe();
    }
  }

  public toggleView(): void {
    this.isNewRecordView = !this.isNewRecordView;
    if (!this.isNewRecordView) {
      this.searchCedula = "";
      this.lastSearchedCedula = "";
      this.militarData = null;
      this.calculosData = null;
      this.isLoadingCalculos = false;
      this.historyTableData = [];
      this.isCloneMode = false;
    }
  }

  // --- GETTERS DE CONTEO Y CATÁLOGOS ---
  public get totalTodos(): number {
    return this.masterData.length;
  }

  public get totalAntiguedad(): number {
    return this.masterData.filter((i) => i.tipoKey === "ANTIGUEDAD").length;
  }

  public get totalIntereses(): number {
    return this.masterData.filter((i) => i.tipoKey === "INTERESES").length;
  }

  public get motivosDisponibles(): ICatalogoItem[] {
    if (Array.isArray(this.lstMotivos) && this.lstMotivos.length > 0) {
      const mapped = this.lstMotivos
        .map((m: any) => ({
          id: Number(m?.id ?? m?.motivo_id ?? m?.codigo ?? 0),
          nombre: String(
            m?.nombre ?? m?.descripcion ?? m?.motivo ?? m?.desc_motivo ?? "",
          )
            .trim()
            .toUpperCase(),
        }))
        .filter((m) => m.id > 0 && m.nombre.length > 0);
      if (mapped.length > 0) return mapped;
    }
    return MOTIVOS_JUDICIALES_FALLBACK;
  }

  public get ciudadesFiltradas(): ICatalogoItem[] {
    const estId = Number(this.medidaForm.estado_id || 0);
    const est = this.estadosCatalogo.find((e) => e.id === estId);
    return est ? est.ciudades : [];
  }

  public get municipiosFiltrados(): ICatalogoItem[] {
    const estId = Number(this.medidaForm.estado_id || 0);
    const est = this.estadosCatalogo.find((e) => e.id === estId);
    return est ? est.municipios : [];
  }

  public onEstadoChange(): void {
    const ciudades = this.ciudadesFiltradas;
    const municipios = this.municipiosFiltrados;
    this.medidaForm.ciudad_id =
      ciudades.length === 1 ? String(ciudades[0].id) : "";
    this.medidaForm.municipio_id =
      municipios.length === 1 ? String(municipios[0].id) : "";
  }

  // --- GETTERS FINANCIEROS PACE ---
  public get totalAsignacionAntiguedad(): number {
    return Number(this.calculosData?.base?.asignacion_antiguedad || 0);
  }

  public get totalDepositadoBanco(): number {
    return Number(
      this.calculosData?.base?.depositado_en_banco ??
        this.calculosData?.base?.deposito_banco ??
        0,
    );
  }

  public get totalEmbargosPrevios(): number {
    return Number(
      this.calculosData?.movimientos?.embargo ??
        this.calculosData?.base?.total_embargo ??
        this.calculosData?.movimientos?.embargos ??
        0,
    );
  }

  public get saldoDisponibleMilitar(): number {
    const base = this.calculosData?.base;
    if (!base) return 0;
    return Number(
      base?.saldo_disponible ??
        this.calculosData?.saldo_disponible ??
        base?.depositado_en_banco ??
        base?.deposito_banco ??
        0,
    );
  }

  public get baseCalculoPorcentaje(): number {
    if (String(this.medidaForm.tipo_medida_id) === "2") {
      return Number(
        this.calculosData?.base?.intereses ??
          this.calculosData?.movimientos?.intereses ??
          this.saldoDisponibleMilitar ??
          0,
      );
    }
    return this.saldoDisponibleMilitar > 0
      ? this.saldoDisponibleMilitar
      : this.totalAsignacionAntiguedad;
  }

  public get advertenciaSituacionMilitar(): string {
    if (!this.militarData) return "";
    const statusId = Number(
      this.militarData?.status_id ?? this.calculosData?.base?.status_id ?? 0,
    );
    if (statusId === (this.prestacionesCfg?.estatusBeneficiarioFiniquito ?? 203)) {
      return "Militar en estatus FINIQUITADO (203). Verifique disponibilidad antes de registrar o ejecutar la medida.";
    }
    let sitVal =
      this.militarData?.situacion ||
      this.militarData?.persona?.datobasico?.situacion;
    if (typeof sitVal === "object" && sitVal !== null) {
      sitVal = sitVal.abreviatura || sitVal.nombre || "";
    }
    const sit = String(sitVal || "").trim().toUpperCase();
    if (sit && sit !== "ACT" && sit !== "ACTIVO") {
      return `Militar en situación ${sit}. Valide si posee saldo disponible para la retención judicial.`;
    }
    return "";
  }

  public get excedeSaldoDisponible(): boolean {
    const monto = Number(this.medidaForm.total_monto || 0);
    return (
      Boolean(this.calculosData) &&
      this.saldoDisponibleMilitar > 0 &&
      monto > this.saldoDisponibleMilitar
    );
  }

  public get militarNombreCompleto(): string {
    const p = this.militarData?.persona?.datobasico;
    if (p?.nombrecompleto) return p.nombrecompleto;
    const nombres = p?.nombres || this.militarData?.nombres || "";
    const apellidos = p?.apellidos || this.militarData?.apellidos || "";
    return `${nombres} ${apellidos}`.trim();
  }

  public get militarGrado(): string {
    return (
      this.militarData?.grado?.descripcion ||
      this.militarData?.nombre_grado ||
      ""
    ).trim();
  }

  public get militarCedula(): string {
    return String(
      this.militarData?.cedula ||
        this.militarData?.persona?.datobasico?.cedula ||
        this.searchCedula ||
        "",
    ).trim();
  }

  public get militarComponente(): string {
    return (
      this.militarData?.componente?.descripcion ||
      this.militarData?.nombre_componente ||
      ""
    ).trim();
  }

  // --- FILTROS Y BÚSQUEDA ---
  public setFiltroTipo(tipo: string): void {
    this.filtroTipo = tipo;
    this.aplicarFiltros();
  }

  public aplicarFiltros(): void {
    let result = [...this.masterData];
    if (this.filtroTipo === "ANTIGUEDAD") {
      result = result.filter((i) => i.tipoKey === "ANTIGUEDAD");
    } else if (this.filtroTipo === "INTERESES") {
      result = result.filter((i) => i.tipoKey === "INTERESES");
    }

    if (this.currentSearchTerm) {
      const st = this.currentSearchTerm.toLowerCase().trim();
      result = result.filter(
        (item) =>
          String(item.cedula || "").toLowerCase().includes(st) ||
          String(item.titularNombre || "").toLowerCase().includes(st) ||
          String(item.grado || "").toLowerCase().includes(st) ||
          String(item.nombre || "").toLowerCase().includes(st) ||
          String(item.ci_beneficiario || "").toLowerCase().includes(st) ||
          String(item.expediente || "").toLowerCase().includes(st) ||
          String(item.oficio || "").toLowerCase().includes(st) ||
          String(item.tipoNombre || "").toLowerCase().includes(st),
      );
    }

    this.mainTableData = result;
    this.cdr.markForCheck();
  }

  public onMailboxSearch(term: string): void {
    this.currentSearchTerm = term || "";
    this.aplicarFiltros();
  }

  public onMailboxTabSwitch(tabId: string): void {
    this.onTabSwitch(tabId, () => {
      this.loadData();
    });
  }

  public loadData(): void {
    this.getMedidasJudiciales();
  }

  // --- CONSULTA PRINCIPAL DE BANDEJA ---
  public getMedidasJudiciales(): void {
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

    const statusActual = this.currentTabId || this.STATUS_ACTIVO;
    this.configurarAccionesPorEstatus(statusActual);

    const payload = {
      funcion: environment.funcion.CONSULTAR_MEDIDAS_JUDICIALES,
      parametros: `${statusActual},${fDesde},${fHasta}`,
    };

    this.isTableLoading = true;

    this.apiService.post("crud", payload).subscribe({
      next: (data: any) => {
        this.isTableLoading = false;
        if (data && Array.isArray(data.Cuerpo) && data.Cuerpo.length > 0) {
          this.lstMedidas = data.Cuerpo;
          this.masterData = this.lstMedidas.map((item: any) =>
            this.mapearMedidaBandeja(item, statusActual),
          );
          this.aplicarFiltros();
        } else {
          this.lstMedidas = [];
          this.masterData = [];
          this.mainTableData = [];
        }
        this.cdr.markForCheck();
      },
      error: (err: any) => {
        this.isTableLoading = false;
        console.error("Error HTTP al consultar medidas judiciales", err);
        this.utilService.AlertMini(
          "top-end",
          "error",
          "No se pudieron consultar las medidas judiciales.",
          3500,
        );
        this.cdr.markForCheck();
      },
    });
  }

  private configurarAccionesPorEstatus(statusId: string): void {
    if (statusId === this.STATUS_ACTIVO) {
      this.mainTableConfig.actions = [
        {
          name: "ver",
          icon: "fa-eye",
          tooltip: "Ver Detalle del Expediente",
          buttonClass: "btn-circular btn-info-soft shadow-sm ml-1",
        },
        {
          name: "ejecutar",
          icon: "fa-check-double",
          tooltip: "Ejecutar / Marcar Pagada (223)",
          buttonClass: "btn-circular btn-teal-soft shadow-sm ml-1",
        },
        {
          name: "suspender",
          icon: "fa-pause",
          tooltip: "Suspender Medida (222)",
          buttonClass: "btn-circular btn-warning-soft shadow-sm ml-1",
        },
        {
          name: "inactivar",
          icon: "fa-ban",
          tooltip: "Inactivar / Levantar Medida (221)",
          buttonClass: "btn-circular btn-danger-soft shadow-sm ml-1",
        },
      ];
    } else if (
      statusId === this.STATUS_INACTIVO ||
      statusId === this.STATUS_SUSPENDIDA
    ) {
      this.mainTableConfig.actions = [
        {
          name: "ver",
          icon: "fa-eye",
          tooltip: "Ver Detalle del Expediente",
          buttonClass: "btn-circular btn-info-soft shadow-sm ml-1",
        },
        {
          name: "reactivar",
          icon: "fa-play",
          tooltip: "Reactivar Medida (220)",
          buttonClass: "btn-circular btn-success-soft shadow-sm ml-1",
        },
      ];
    } else {
      this.mainTableConfig.actions = [
        {
          name: "ver",
          icon: "fa-eye",
          tooltip: "Ver Detalle del Expediente",
          buttonClass: "btn-circular btn-info-soft shadow-sm ml-1",
        },
      ];
    }
  }

  private mapearMedidaBandeja(item: any, fallbackStatus: string): any {
    const rawTipo = String(
      item.tipo_medida || item.tipo_medida_id || item.tipo || "",
    ).toUpperCase();

    const esAntiguedad =
      item.tipo_medida_id == 1 ||
      rawTipo.includes("ANTIGUEDAD") ||
      rawTipo.includes("ASIG");
    const esInteres =
      item.tipo_medida_id == 2 || rawTipo.includes("INTERES");

    const tipoKey = esAntiguedad
      ? "ANTIGUEDAD"
      : esInteres
        ? "INTERESES"
        : "OTRO";
    const tipoName = esAntiguedad
      ? "ASIG. ANTIGÜEDAD"
      : esInteres
        ? "INTERESES"
        : "MEDIDA JUDICIAL";

    const tipoPrefix = esAntiguedad ? "AA" : esInteres ? "INT" : "MJ";
    const tipoBadge = esAntiguedad
      ? `<span class="badge prest-comp-badge prest-comp-ej" title="Asignación de Antigüedad"><i class="fas fa-shield-alt mr-1"></i>${tipoPrefix}</span>`
      : esInteres
        ? `<span class="badge prest-comp-badge prest-comp-ar" title="Intereses"><i class="fas fa-percentage mr-1"></i>${tipoPrefix}</span>`
        : `<span class="badge prest-comp-badge prest-comp-default" title="Medida Judicial"><i class="fas fa-gavel mr-1"></i>${tipoPrefix}</span>`;

    const gradoNom = (item.grado_nombre || item.grado_descripcion || "")
      .trim()
      .toUpperCase();
    const nombresTitular = (item.nombres || "").trim().toUpperCase();
    const apellidosTitular = (item.apellidos || "").trim().toUpperCase();
    const titularCompleto =
      `${nombresTitular} ${apellidosTitular}`.trim() ||
      (item.nombre_militar || "S/N");
    const cedulaTitular = item.cedula || "S/N";

    const titularHtml = `
      <div class="d-flex align-items-center py-1">
        <div class="rounded-circle d-flex align-items-center justify-content-center mr-2"
             style="width: 28px; height: 28px; min-width: 28px; background: #f1f5f9; color: #475569; font-size: 0.7rem;">
          <i class="fas fa-user-shield"></i>
        </div>
        <div class="d-flex flex-column text-truncate" style="line-height: 1.25;">
          <div class="d-flex align-items-center text-truncate">
            ${gradoNom ? `<span class="badge px-1 py-0 mr-1 font-weight-600" style="font-size: 0.65rem; background-color: #f1f5f9; color: #334155; border: 1px solid #e2e8f0;">${gradoNom}</span>` : ""}
            <span class="text-truncate font-weight-600" style="font-size: 0.82rem; color: #0f172a;" title="${titularCompleto}">${titularCompleto}</span>
          </div>
          <span class="text-muted d-inline-flex align-items-center" style="font-size: 0.72rem;">
            <span class="mr-1" style="color: #94a3b8;">C.I.</span>
            <span style="color: #475569; font-weight: 600;">${this.formatCedula(cedulaTitular)}</span>
          </span>
        </div>
      </div>
    `;

    const beneficiarioNom = (item.n_beneficiario || "S/N").toUpperCase();
    const cedulaBeneficiario =
      item.ci_beneficiario || item.cedula_beneficiario || "S/N";

    const beneficiarioHtml = `
      <div class="d-flex align-items-center py-1">
        <div class="rounded-circle d-flex align-items-center justify-content-center mr-2"
             style="width: 28px; height: 28px; min-width: 28px; background: #e6f4f3; color: #4a8b89; font-size: 0.7rem;">
          <i class="fas fa-user"></i>
        </div>
        <div class="d-flex flex-column text-truncate" style="line-height: 1.25;">
          <span class="text-truncate font-weight-600" style="font-size: 0.82rem; color: #1e293b;" title="${beneficiarioNom}">${beneficiarioNom}</span>
          <span class="text-muted d-inline-flex align-items-center" style="font-size: 0.72rem;">
            <span class="mr-1" style="color: #94a3b8;">C.I.</span>
            <span style="color: #475569; font-weight: 600;">${this.formatCedula(cedulaBeneficiario)}</span>
          </span>
        </div>
      </div>
    `;

    const oficioVal = (item.nro_oficio || "S/N").toUpperCase();
    const expedienteVal = (item.nro_expediente || "S/N").toUpperCase();

    const documentoHtml = `
      <div class="d-flex flex-column py-1" style="line-height: 1.25;">
        <div class="d-flex align-items-center mb-1 text-truncate" style="gap: 0.35rem;">
          ${tipoBadge}
          <span class="text-truncate font-weight-600" style="font-size: 0.8rem; color: #1e293b;" title="N° Oficio: ${oficioVal}">
            ${oficioVal}
          </span>
        </div>
        <div class="text-muted d-inline-flex align-items-center" style="font-size: 0.72rem;">
          <span class="mr-1" style="color: #94a3b8;">Exp.</span>
          <span class="text-truncate" style="color: #475569; font-weight: 500;" title="Expediente: ${expedienteVal}">${expedienteVal}</span>
        </div>
      </div>
    `;

    const statusId = String(item.status_id || fallbackStatus);

    return {
      ...item,
      status_id: Number(statusId) || Number(this.STATUS_ACTIVO),
      tipoKey,
      tipoNombre: tipoName,
      tipoFormat: tipoBadge,
      tipo: tipoName,
      titularFormat: titularHtml,
      titularNombre: titularCompleto,
      grado: gradoNom,
      beneficiarioFormat: beneficiarioHtml,
      nombre: beneficiarioNom,
      oficio: oficioVal,
      expediente: expedienteVal,
      documentoFormat: documentoHtml,
      fechaDoc: this.formatFechaDisplay(item.f_documento),
      montoFormat: `<span class="font-weight-bold" style="color: #0f172a; font-size: 0.88rem; font-variant-numeric: tabular-nums;">Bs. ${Number(item.total_monto || 0).toLocaleString("es-VE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>`,
      estatusFormat: this.getStatusBadge(statusId),
    };
  }

  // --- BÚSQUEDA DE MILITAR + PACE ---
  public buscarMilitar(force: boolean = false): void {
    const cedulaLimpia = String(this.searchCedula || "").trim();
    if (!cedulaLimpia || this.isSearching) {
      return;
    }
    if (!force && cedulaLimpia === this.lastSearchedCedula) {
      return;
    }

    this.isSearching = true;
    this.lastSearchedCedula = cedulaLimpia;
    this.militarData = null;
    this.calculosData = null;
    this.isLoadingCalculos = false;
    this.historyTableData = [];

    const cargo = this.loginService.Usuario?.cargo || "";

    this.prestacionesService
      .buscarMilitarPorCedula(cedulaLimpia, cargo)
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
              this.getMedidasJudicialesID();
              this.cargarCalculosPACE(cedulaLimpia);
            } else {
              this.utilService.AlertMini(
                "top-end",
                "warning",
                "No se encontraron resultados para la cédula ingresada.",
                3000,
              );
            }
          } catch (e) {
            console.error("Excepción procesando buscarMilitarPorCedula:", e);
          }
          this.isSearching = false;
          this.cdr.markForCheck();
        },
        error: (err) => {
          console.error("Error HTTP al buscar militar", err);
          this.isSearching = false;
          this.utilService.AlertMini(
            "top-end",
            "error",
            "Ocurrió un error al consultar la cédula en el servidor.",
            3500,
          );
          this.cdr.markForCheck();
        },
      });
  }

  private cargarCalculosPACE(cedula: string): void {
    this.isLoadingCalculos = true;
    this.prestacionesService.obtenerDirectivaId(cedula).subscribe({
      next: (dirData: any) => {
        const directivaObj = dirData?.Cuerpo?.[0];
        const directivaId = Number(directivaObj?.directiva_sueldo_id || 1);
        const gradoId =
          directivaObj?.grado_id ||
          this.militarData?.grado_id ||
          this.militarData?.grado?.id;

        this.prestacionesService
          .iniciarCalculosPrestaciones(directivaId, cedula, "", gradoId)
          .subscribe({
            next: () => {
              // El resultado llega de forma reactiva por calculos$
            },
            error: (calcErr) => {
              this.isLoadingCalculos = false;
              console.warn("No se pudo iniciar cálculo PACE en Judiciales:", calcErr);
              this.cdr.markForCheck();
            },
          });
      },
      error: (dirErr) => {
        this.isLoadingCalculos = false;
        console.warn("No se pudo obtener directiva en Judiciales:", dirErr);
        this.cdr.markForCheck();
      },
    });
  }

  // --- MODAL REGISTRO (WIZARD 4 PASOS) ---
  public solicitarMedida(): void {
    const todayStr = new Date().toISOString().substring(0, 10);
    const primerMotivo = this.motivosDisponibles[0]?.id || 1;
    this.isCloneMode = false;
    this.modalidadCalculo = "PORCENTAJE";
    this.medidaForm = {
      tipo_medida_id: "1",
      motivo_id: primerMotivo,
      f_documento: todayStr,
      f_recepcion: todayStr,
      forma_pago_id: "",
      porcentaje: 0,
      unidad_tributaria: 0,
      mensualidades: 0,
      salario: 0,
      cantidad_salario: 0,
      total_monto: 0,
      estado_id: "",
      ciudad_id: "",
      municipio_id: "",
      parentesco_id: "",
    };
    this.currentModalStep = 1;
    this.modalService.open(this.modalSolicitar, {
      centered: true,
      size: "lg",
      windowClass: "pastel-modal modal-finiquito-wide",
    });
  }

  public abrirClonDesdeHistorial(row: any): void {
    const todayStr = new Date().toISOString().substring(0, 10);
    this.isCloneMode = true;
    this.medidaForm = {
      ...row,
      motivo_id: Number(row?.motivo_id || this.motivosDisponibles[0]?.id || 1),
      tipo_medida_id: String(row?.tipo_medida_id || "1"),
      forma_pago_id: row?.forma_pago_id ? String(row.forma_pago_id) : "",
      parentesco_id: row?.parentesco_id ? String(row.parentesco_id) : "",
      salario: Number(row?.cantidad_salario ?? row?.salario ?? 0),
      f_documento: todayStr,
      f_recepcion: todayStr,
      nro_oficio: "",
      status_id: Number(this.STATUS_ACTIVO),
    };

    // Ubicar estado correspondiente al municipio_id guardado
    const munId = Number(row?.municipio_id || 0);
    const estadoMatch = this.estadosCatalogo.find((e) =>
      e.municipios.some((m) => m.id === munId),
    );
    if (estadoMatch) {
      this.medidaForm.estado_id = String(estadoMatch.id);
      this.medidaForm.ciudad_id = estadoMatch.ciudades[0]
        ? String(estadoMatch.ciudades[0].id)
        : "";
      this.medidaForm.municipio_id = String(munId);
    }

    // Deducir modalidad principal
    if (Number(row?.porcentaje || 0) > 0) {
      this.modalidadCalculo = "PORCENTAJE";
    } else if (
      Number(row?.cantidad_salario || 0) > 0 &&
      Number(row?.mensualidades || 0) > 0
    ) {
      this.modalidadCalculo = "SALARIOS";
    } else if (Number(row?.unidad_tributaria || 0) > 0) {
      this.modalidadCalculo = "UT";
    } else {
      this.modalidadCalculo = "MONTO_FIJO";
    }

    this.currentModalStep = 1;
    this.modalService.open(this.modalSolicitar, {
      centered: true,
      size: "lg",
      windowClass: "pastel-modal modal-finiquito-wide",
    });
  }

  public setModalidadCalculo(modalidad: ModalidadCalculoMedida): void {
    this.modalidadCalculo = modalidad;
    if (modalidad === "PORCENTAJE") {
      this.medidaForm.unidad_tributaria = 0;
      this.medidaForm.salario = 0;
      this.medidaForm.cantidad_salario = 0;
      this.medidaForm.mensualidades = 0;
      this.calcularPorPorcentaje();
    } else if (modalidad === "SALARIOS") {
      this.medidaForm.porcentaje = 0;
      this.medidaForm.unidad_tributaria = 0;
      this.calcularMontoTotal();
    } else if (modalidad === "UT") {
      this.medidaForm.porcentaje = 0;
      this.medidaForm.salario = 0;
      this.medidaForm.cantidad_salario = 0;
      this.medidaForm.mensualidades = 0;
      this.calcularPorUT();
    } else {
      this.medidaForm.porcentaje = 0;
      this.medidaForm.unidad_tributaria = 0;
      this.medidaForm.salario = 0;
      this.medidaForm.cantidad_salario = 0;
      this.medidaForm.mensualidades = 0;
    }
  }

  public calcularPorPorcentaje(): void {
    let pct = Number(this.medidaForm.porcentaje || 0);
    if (pct < 0) pct = 0;
    if (pct > 100) pct = 100;
    this.medidaForm.porcentaje = pct;
    const base = this.baseCalculoPorcentaje;
    if (base > 0 && pct > 0) {
      this.medidaForm.total_monto = Number(((base * pct) / 100).toFixed(2));
    }
  }

  public calcularMontoTotal(): void {
    const salario =
      Number(this.medidaForm.salario ?? this.medidaForm.cantidad_salario) || 0;
    const mensualidades = Number(this.medidaForm.mensualidades) || 0;
    this.medidaForm.salario = salario;
    this.medidaForm.cantidad_salario = salario;
    this.medidaForm.total_monto = parseFloat(
      (salario * mensualidades).toFixed(2),
    );
  }

  public calcularPorUT(): void {
    const uts = Number(this.medidaForm.unidad_tributaria || 0);
    if (uts > 0 && this.valorUTReferencia > 0) {
      this.medidaForm.total_monto = Number(
        (uts * this.valorUTReferencia).toFixed(2),
      );
    }
  }

  public validarPaso(step: number): string | null {
    if (step === 1) {
      if (!this.medidaForm.tipo_medida_id) {
        return "Seleccione el Tipo de Medida Judicial.";
      }
      if (!this.medidaForm.f_documento) {
        return "Indique la Fecha del Documento judicial.";
      }
      if (!String(this.medidaForm.nro_oficio || "").trim()) {
        return "Ingrese el Número de Oficio.";
      }
      if (!String(this.medidaForm.nro_expediente || "").trim()) {
        return "Ingrese el Número de Expediente Judicial.";
      }
    }

    if (step === 2) {
      if (!this.medidaForm.forma_pago_id) {
        return "Seleccione la Forma de Pago.";
      }
      const total = Number(this.medidaForm.total_monto || 0);
      if (this.modalidadCalculo === "PORCENTAJE") {
        const pct = Number(this.medidaForm.porcentaje || 0);
        if (pct <= 0 || pct > 100) {
          return "Ingrese un Porcentaje válido entre 1% y 100%.";
        }
      } else if (this.modalidadCalculo === "SALARIOS") {
        const sal = Number(this.medidaForm.salario || 0);
        const men = Number(this.medidaForm.mensualidades || 0);
        if (sal <= 0 || men <= 0) {
          return "Ingrese Salario y Mensualidades mayores a cero.";
        }
      } else if (this.modalidadCalculo === "UT") {
        const ut = Number(this.medidaForm.unidad_tributaria || 0);
        if (ut <= 0) {
          return "Ingrese una cantidad de Unidades Tributarias mayor a cero.";
        }
      }
      if (total <= 0) {
        return "El Monto Total a retener debe ser mayor a cero (Bs.).";
      }
    }

    if (step === 3) {
      if (!String(this.medidaForm.institucion || "").trim()) {
        return "Indique el Juzgado o Institución Judicial emisora (Art. 7 Ley Negro Primero).";
      }
    }

    if (step === 4) {
      if (!String(this.medidaForm.ci_beneficiario || "").trim()) {
        return "Ingrese la Cédula del Beneficiario.";
      }
      if (!String(this.medidaForm.n_beneficiario || "").trim()) {
        return "Ingrese el Nombre completo del Beneficiario.";
      }
      if (!this.medidaForm.parentesco_id) {
        return "Seleccione el Parentesco del Beneficiario.";
      }
    }

    return null;
  }

  public irAlPaso(targetStep: number): void {
    if (targetStep < this.currentModalStep) {
      this.currentModalStep = targetStep;
      return;
    }
    for (let s = this.currentModalStep; s < targetStep; s++) {
      const error = this.validarPaso(s);
      if (error) {
        this.utilService.AlertMini("top-end", "warning", error, 3500);
        return;
      }
    }
    this.currentModalStep = targetStep;
  }

  public nextStep(): void {
    const error = this.validarPaso(this.currentModalStep);
    if (error) {
      this.utilService.AlertMini("top-end", "warning", error, 3500);
      return;
    }
    if (this.currentModalStep < 4) {
      this.currentModalStep++;
    }
  }

  public prevStep(): void {
    if (this.currentModalStep > 1) {
      this.currentModalStep--;
    }
  }

  // --- EVENTOS DE TABLA PRINCIPAL E HISTORIAL ---
  public onRowClick(row: any): void {
    if (!row) return;
    this.selectedRecord = row;
    this.modalService.open(this.modalDetalle, {
      centered: true,
      size: "lg",
      windowClass: "pastel-modal",
    });
  }

  public onHistoryAction(event: any): void {
    const row = event?.row;
    if (!row) return;
    if (event.actionName === "ver") {
      this.onRowClick(row);
    } else if (event.actionName === "clonar" || event.actionName === "editar") {
      this.abrirClonDesdeHistorial(row);
    }
  }

  public onActionClick(event: any): void {
    const action = event.actionName || event.action;
    const row = event.row;
    this.selectedRecord = row;

    if (action === "ver") {
      this.onRowClick(row);
      return;
    }

    if (action === "modificar" || action === "editar") {
      this.irAlHistorialDesdeDetalle(row);
      return;
    }

    if (action === "ejecutar" || action === "aprobar") {
      this.medidasMismaFechaCount = this.contarMedidasMismaFecha(row);
      this.modalService.open(this.modalAprobar, {
        centered: true,
        size: "md",
        windowClass: "pastel-modal",
      });
      return;
    }

    if (action === "suspender") {
      this.abrirModalCambioEstatus(row, {
        nuevoEstatus: this.STATUS_SUSPENDIDA,
        accionNombre: "suspendida",
        titulo: "¿Suspender Medida Judicial?",
        descripcion:
          "La medida pasará a estatus SUSPENDIDA (222) y pausará temporalmente su retención hasta ser reactivada.",
        textoBoton: "Suspender Medida",
        tono: "amber",
        icono: "fa-pause",
      });
      return;
    }

    if (action === "inactivar") {
      this.abrirModalCambioEstatus(row, {
        nuevoEstatus: this.STATUS_INACTIVO,
        accionNombre: "inactivada",
        titulo: "¿Inactivar / Levantar Medida?",
        descripcion:
          "La medida pasará a estatus INACTIVO (221) y dejará de aplicarse sobre las prestaciones del titular.",
        textoBoton: "Inactivar Medida",
        tono: "red",
        icono: "fa-ban",
      });
      return;
    }

    if (action === "reactivar") {
      this.abrirModalCambioEstatus(row, {
        nuevoEstatus: this.STATUS_ACTIVO,
        accionNombre: "reactivada",
        titulo: "¿Reactivar Medida Judicial?",
        descripcion:
          "La medida volverá a estatus ACTIVO (220) y se reactivará su vigencia sobre el titular.",
        textoBoton: "Reactivar Medida",
        tono: "emerald",
        icono: "fa-play",
      });
    }
  }

  public irAlHistorialDesdeDetalle(row: any): void {
    this.modalService.dismissAll();
    this.isNewRecordView = true;
    this.searchCedula = String(row?.cedula || "").trim();
    this.lastSearchedCedula = "";
    this.buscarMilitar(true);
  }

  private abrirModalCambioEstatus(row: any, cfg: ICambioEstatusConfig): void {
    this.selectedRecord = row;
    this.cambioEstatusCfg = cfg;
    this.medidasMismaFechaCount = this.contarMedidasMismaFecha(row);
    this.modalService.open(this.modalCambioEstatus, {
      centered: true,
      size: "md",
      windowClass: "pastel-modal",
    });
  }

  public confirmarCambioEstatus(): void {
    if (!this.selectedRecord || !this.cambioEstatusCfg) return;
    this.cambiarEstatusMedida(
      this.selectedRecord,
      this.cambioEstatusCfg.nuevoEstatus,
      this.cambioEstatusCfg.accionNombre,
    );
  }

  public confirmarEjecucion(): void {
    if (!this.selectedRecord) return;
    this.cambiarEstatusMedida(
      this.selectedRecord,
      this.STATUS_EJECUTADA,
      "ejecutada",
    );
  }

  public contarMedidasMismaFecha(row: any): number {
    if (!row) return 1;
    const ced = String(row.cedula || "").trim();
    const fDoc = this.extraerFechaIso(row.f_documento);
    if (!ced || !fDoc) return 1;
    const fuente =
      this.masterData.length > 0 ? this.masterData : this.historyTableData;
    const count = fuente.filter(
      (item) =>
        String(item.cedula || "").trim() === ced &&
        this.extraerFechaIso(item.f_documento) === fDoc,
    ).length;
    return count > 0 ? count : 1;
  }

  /**
   * Contrato confirmado de IPSFA_UMedidasJudicialesEstatus:
   * update medida_judicial set status_id = $2 where cedula = '$0' and f_documento = '$1'
   */
  public cambiarEstatusMedida(
    row: any,
    nuevoEstatus: string | number,
    accionNombre: string,
  ): void {
    const cedula = String(row?.cedula || "").replace(/,/g, "").trim();
    const fDoc = this.extraerFechaIso(row?.f_documento);

    if (!cedula || !fDoc) {
      this.utilService.AlertMini(
        "top-end",
        "warning",
        "La medida no posee cédula o fecha de documento válida para actualizar estatus.",
        3500,
      );
      return;
    }

    this.isProcessingAction = true;
    this.xAPI = {} as IAPICore;
    this.xAPI.funcion = environment.funcion.ACTUALIZAR_MEDIDA_JUDICIAL_ESTATUS;
    this.xAPI.parametros = `${cedula},${fDoc},${nuevoEstatus}`;

    this.apiService.post("crud", this.xAPI).subscribe({
      next: (data: any) => {
        this.isProcessingAction = false;
        if (this.esRespuestaErrorSandra(data)) {
          const msg =
            String(data?.msj || "").trim() ||
            "El servidor rechazó el cambio de estatus de la medida judicial.";
          console.error("Error Sandra al cambiar estatus judicial:", data);
          this.utilService.AlertMini("top-end", "error", msg, 4000);
          this.cdr.markForCheck();
          return;
        }

        this.modalService.dismissAll();
        this.utilService.AlertMini(
          "top-end",
          "success",
          `La medida judicial ha sido ${accionNombre} exitosamente.`,
          2800,
        );
        this.loadData();
        if (this.isNewRecordView && this.searchCedula) {
          this.getMedidasJudicialesID();
        }
        this.cdr.markForCheck();
      },
      error: (err: any) => {
        this.isProcessingAction = false;
        console.error(`Error al ${accionNombre} la medida judicial:`, err);
        this.utilService.AlertMini(
          "top-end",
          "error",
          "Ocurrió un error al intentar cambiar el estatus de la medida judicial.",
          4000,
        );
        this.cdr.markForCheck();
      },
    });
  }

  // --- EXPORTAR CSV ---
  public exportarCSV(): void {
    this.modalService.open(this.modalCSV, {
      centered: true,
      size: "md",
      windowClass: "pastel-modal",
    });
  }

  public confirmarCSV(): void {
    const dataToExport =
      this.mainTableData && this.mainTableData.length > 0
        ? this.mainTableData
        : this.masterData && this.masterData.length > 0
          ? this.masterData
          : this.lstMedidas;

    if (!dataToExport || dataToExport.length === 0) {
      this.utilService.AlertMini(
        "top-end",
        "info",
        "No hay registros disponibles para exportar a CSV.",
        2800,
      );
      this.modalService.dismissAll();
      return;
    }

    const tabName =
      this.workflowTabs.find((t: any) => t.id === this.currentTabId)?.nombre ||
      "medidas";
    const cleanTabName = tabName.toLowerCase().replace(/[^a-z0-9]/g, "_");
    const today = new Date().toISOString().substring(0, 10);
    const filename = `medidas_judiciales_${cleanTabName}_${today}.csv`;

    this.downloadCSV(dataToExport, filename);
    this.modalService.dismissAll();
  }

  public downloadCSV(data: any[], filename: string): void {
    if (!data || data.length === 0) return;

    const separator = ";";
    const columns: { header: string; getValue: (row: any) => any }[] = [
      { header: "CEDULA_TITULAR", getValue: (r) => r.cedula || "" },
      { header: "GRADO", getValue: (r) => r.grado || r.grado_nombre || "" },
      {
        header: "TITULAR",
        getValue: (r) =>
          r.titularNombre ||
          `${r.nombres || ""} ${r.apellidos || ""}`.trim() ||
          r.nombre_militar ||
          "",
      },
      { header: "TIPO_MEDIDA", getValue: (r) => r.tipo || r.tipoNombre || "" },
      { header: "NRO_OFICIO", getValue: (r) => r.oficio || r.nro_oficio || "" },
      {
        header: "NRO_EXPEDIENTE",
        getValue: (r) => r.expediente || r.nro_expediente || "",
      },
      {
        header: "FECHA_DOCUMENTO",
        getValue: (r) => this.extraerFechaIso(r.f_documento),
      },
      {
        header: "CEDULA_BENEFICIARIO",
        getValue: (r) => r.ci_beneficiario || r.cedula_beneficiario || "",
      },
      {
        header: "BENEFICIARIO",
        getValue: (r) => r.n_beneficiario || r.nombre || "",
      },
      {
        header: "TOTAL_MONTO",
        getValue: (r) =>
          r.total_monto !== undefined && r.total_monto !== null
            ? r.total_monto
            : "",
      },
      { header: "PORCENTAJE", getValue: (r) => r.porcentaje ?? "" },
      {
        header: "UNIDAD_TRIBUTARIA",
        getValue: (r) => r.unidad_tributaria ?? "",
      },
      {
        header: "CANTIDAD_SALARIO",
        getValue: (r) => r.cantidad_salario ?? "",
      },
      { header: "MENSUALIDADES", getValue: (r) => r.mensualidades ?? "" },
      {
        header: "FORMA_PAGO",
        getValue: (r) => this.getFormaPagoLabel(r.forma_pago_id),
      },
      {
        header: "DESC_EMBARGO",
        getValue: (r) => r.desc_embargo || "",
      },
      {
        header: "INSTITUCION_TRIBUNAL",
        getValue: (r) => r.desc_institucion || r.institucion || "",
      },
      {
        header: "AUTORIDAD",
        getValue: (r) => r.nombre_autoridad || "",
      },
      {
        header: "CARGO_AUTORIDAD",
        getValue: (r) => r.cargo_autoridad || "",
      },
      {
        header: "ESTATUS",
        getValue: (r) => this.getEstatusLabel(r.status_id),
      },
      { header: "FECHA_CREACION", getValue: (r) => r.f_creacion || "" },
      { header: "USUARIO_CREACION", getValue: (r) => r.usr_creacion || "" },
    ];

    const headerLine = columns.map((c) => c.header).join(separator);
    const lines = data.map((row) =>
      columns
        .map((col) => {
          let val = col.getValue(row);
          if (val === null || val === undefined) val = "";
          let cellStr = String(val).replace(/"/g, '""');
          if (cellStr.search(/("|,|;|\n|\r)/g) >= 0) {
            cellStr = `"${cellStr}"`;
          }
          return cellStr;
        })
        .join(separator),
    );

    const csvContent = headerLine + "\n" + lines.join("\n");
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
    }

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

    this.utilService.AlertMini(
      "top-end",
      "success",
      `Archivo '${filename}' generado exitosamente.`,
      2500,
    );
  }

  // --- CONSTRUCCIÓN DEL PAYLOAD E INSERCIÓN ---
  public get medidaJudicialData(): IMedidaJudicial {
    const now = new Date();
    const fechaDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

    const cedula = String(
      this.militarCedula ||
        this.militarData?.cedula ||
        this.militarData?.persona?.datobasico?.cedula ||
        this.searchCedula ||
        this.medidaForm.cedula ||
        "",
    ).trim();

    const parentescoMap: { [key: string]: number } = {
      "1": 1,
      HIJO: 1,
      HIJA: 1,
      "2": 2,
      ESPOSA: 2,
      CONYUGE: 2,
      ESPOSO: 2,
      "3": 3,
      PADRE: 3,
      MADRE: 3,
      "4": 4,
      CONCUBINA: 4,
      CONCUBINO: 4,
      "5": 5,
      HERMANO: 5,
      HERMANA: 5,
      "6": 6,
      OTRO: 6,
    };
    const pVal = String(this.medidaForm.parentesco_id || "")
      .toUpperCase()
      .trim();
    const parentescoId =
      parentescoMap[pVal] !== undefined
        ? parentescoMap[pVal]
        : parseInt(pVal, 10) || 0;

    const fDoc = this.extraerFechaIso(this.medidaForm.f_documento) || fechaDate;

    const usr =
      this.loginService.Usuario?.usuario ||
      this.loginService.Usuario?.login ||
      this.loginService.Usuario?.id ||
      "SYSTEM";

    const cantSalario =
      Math.round(
        Number(this.medidaForm.cantidad_salario ?? this.medidaForm.salario ?? 0),
      ) || 0;

    return {
      cargo_autoridad: this.sanitizarTextoSandra(
        this.medidaForm.cargo_autoridad,
      ),
      unidad_tributaria:
        Math.round(Number(this.medidaForm.unidad_tributaria || 0)) || 0,
      n_beneficiario: this.sanitizarTextoSandra(
        this.medidaForm.n_beneficiario,
      ).toUpperCase(),
      desc_institucion: this.sanitizarTextoSandra(
        this.medidaForm.desc_institucion || this.medidaForm.institucion,
      ),
      ci_beneficiario: String(this.medidaForm.ci_beneficiario || "").trim(),
      nro_oficio: this.sanitizarTextoSandra(this.medidaForm.nro_oficio),
      cantidad_salario: cantSalario,
      n_autorizado: this.sanitizarTextoSandra(
        this.medidaForm.n_autorizado,
      ).toUpperCase(),
      porcentaje: Math.round(Number(this.medidaForm.porcentaje || 0)) || 0,
      motivo_id: parseInt(String(this.medidaForm.motivo_id || 1), 10) || 1,
      parentesco_id: parentescoId,
      municipio_id:
        parseInt(String(this.medidaForm.municipio_id || 0), 10) || 0,
      nombre_autoridad: this.sanitizarTextoSandra(
        this.medidaForm.nombre_autoridad,
      ),
      ci_autorizado: String(this.medidaForm.ci_autorizado || "").trim(),
      mensualidades:
        parseInt(String(this.medidaForm.mensualidades || 0), 10) || 0,
      desc_embargo: this.sanitizarTextoSandra(this.medidaForm.desc_embargo),
      observ_ult_modificacion: this.sanitizarTextoSandra(
        this.medidaForm.observ_ult_modificacion,
      ),
      cedula: cedula,
      f_documento: fDoc,
      tipo_medida_id:
        parseInt(String(this.medidaForm.tipo_medida_id || 1), 10) || 1,
      total_monto: parseFloat(Number(this.medidaForm.total_monto || 0).toFixed(2)),
      institucion: this.sanitizarTextoSandra(this.medidaForm.institucion),
      forma_pago_id:
        parseInt(String(this.medidaForm.forma_pago_id || 0), 10) || 0,
      nro_expediente: this.sanitizarTextoSandra(this.medidaForm.nro_expediente),
      status_id:
        parseInt(String(this.medidaForm.status_id || this.STATUS_ACTIVO), 10) ||
        Number(this.STATUS_ACTIVO),
      usr_creacion: usr,
      usr_modificacion: String(this.medidaForm.usr_modificacion || ""),
      f_creacion: fechaDate,
      f_ult_modificacion: fechaDate,
    };
  }

  public GuardarMedida(): void {
    if (!this.militarData && !this.searchCedula) {
      this.utilService.AlertMini(
        "top-end",
        "warning",
        "Por favor busque y seleccione un afiliado primero.",
        3000,
      );
      return;
    }

    for (const paso of [1, 2, 3, 4]) {
      const error = this.validarPaso(paso);
      if (error) {
        this.currentModalStep = paso;
        this.utilService.AlertMini("top-end", "warning", error, 3500);
        return;
      }
    }

    this.isSavingMedida = true;
    this.xAPI = {} as IAPICore;
    this.xAPI.funcion = environment.funcion.INSERTAR_MEDIDA_JUDICIAL;
    this.xAPI.valores = JSON.stringify(this.medidaJudicialData);

    this.apiService.post("crud", this.xAPI).subscribe({
      next: (data: any) => {
        this.isSavingMedida = false;
        if (this.esRespuestaErrorSandra(data)) {
          const msg =
            String(data?.msj || "").trim() ||
            "El servidor rechazó el registro de la medida judicial.";
          console.error("Error Sandra al insertar medida judicial:", data);
          this.utilService.AlertMini("top-end", "error", msg, 4500);
          this.cdr.markForCheck();
          return;
        }

        this.modalService.dismissAll();
        if (this.modalExito) {
          this.modalService.open(this.modalExito, {
            centered: true,
            size: "md",
            windowClass: "pastel-modal",
          });
        }
        this.toggleView();
        this.currentTabId = this.STATUS_ACTIVO;
        this.loadData();
        this.cdr.markForCheck();
      },
      error: (err: any) => {
        this.isSavingMedida = false;
        console.error("Error al registrar medida judicial:", err);
        this.utilService.AlertMini(
          "top-end",
          "error",
          "Ocurrió un error al registrar la medida judicial en el servidor.",
          4000,
        );
        this.cdr.markForCheck();
      },
    });
  }

  public cerrarModalExito(): void {
    this.modalService.dismissAll();
  }

  public procesarSolicitud(): void {
    this.GuardarMedida();
  }

  // --- CONSULTA DE CATÁLOGOS E HISTORIAL INDIVIDUAL ---
  public getMotivosJudiciales(): void {
    const payload = {
      funcion: environment.funcion.CONSULTAR_MOTIVOS_MEDIDA_JUDICIAL,
      parametros: `${this.currentTabId || this.STATUS_ACTIVO}`,
    };

    this.apiService.post("crud", payload).subscribe({
      next: (data: any) => {
        if (data && Array.isArray(data.Cuerpo)) {
          this.lstMotivos = data.Cuerpo;
        }
        this.cdr.markForCheck();
      },
      error: (err: any) => {
        console.error("Error HTTP al consultar motivos judiciales", err);
      },
    });
  }

  public getMedidasJudicialesID(): void {
    const cedula = String(this.searchCedula || "").trim();
    if (!cedula) return;

    const payload = {
      funcion: environment.funcion.CONSULTAR_MEDIDAS_JUDICIALES_ID,
      parametros: `${cedula}`,
    };

    this.apiService.post("crud", payload).subscribe({
      next: (data: any) => {
        if (data && Array.isArray(data.Cuerpo) && data.Cuerpo.length > 0) {
          this.lstMedidasID = data.Cuerpo;
          this.historyTableData = this.lstMedidasID.map((item: any) => {
            const fechaStr = this.formatFechaDisplay(item.f_documento);
            const rawTipo = String(
              item.tipo_medida || item.tipo_medida_id || item.tipo || "",
            ).toUpperCase();

            const esAntiguedad =
              item.tipo_medida_id == 1 ||
              rawTipo.includes("ANTIGUEDAD") ||
              rawTipo.includes("ASIG");
            const esInteres =
              item.tipo_medida_id == 2 || rawTipo.includes("INTERES");

            const tipoName = esAntiguedad
              ? "ASIG. ANTIGÜEDAD"
              : esInteres
                ? "INTERESES"
                : "MEDIDA JUDICIAL";

            const tipoPrefix = esAntiguedad ? "AA" : esInteres ? "INT" : "MJ";
            const tipoBadge = esAntiguedad
              ? `<span class="badge prest-comp-badge prest-comp-ej" title="Asignación de Antigüedad"><i class="fas fa-shield-alt mr-1"></i>${tipoPrefix}</span>`
              : esInteres
                ? `<span class="badge prest-comp-badge prest-comp-ar" title="Intereses"><i class="fas fa-percentage mr-1"></i>${tipoPrefix}</span>`
                : `<span class="badge prest-comp-badge prest-comp-default" title="Medida Judicial"><i class="fas fa-gavel mr-1"></i>${tipoPrefix}</span>`;

            const beneficiarioNom = (item.n_beneficiario || "S/N").toUpperCase();
            const cedulaBeneficiario =
              item.ci_beneficiario ||
              item.cedula_beneficiario ||
              item.cedula ||
              "S/N";

            const beneficiarioHtml = `
              <div class="d-flex align-items-center py-1">
                <div class="rounded-circle d-flex align-items-center justify-content-center mr-2"
                     style="width: 26px; height: 26px; min-width: 26px; background: #e6f4f3; color: #4a8b89; font-size: 0.68rem;">
                  <i class="fas fa-user"></i>
                </div>
                <div class="d-flex flex-column text-truncate" style="line-height: 1.25;">
                  <span class="text-truncate font-weight-600" style="font-size: 0.81rem; color: #1e293b;" title="${beneficiarioNom}">${beneficiarioNom}</span>
                  <span class="text-muted d-inline-flex align-items-center" style="font-size: 0.71rem;">
                    <span class="mr-1" style="color: #94a3b8;">C.I.</span>
                    <span style="color: #475569; font-weight: 600;">${this.formatCedula(cedulaBeneficiario)}</span>
                  </span>
                </div>
              </div>
            `;

            let calculoText = `<span class="badge prest-comp-badge prest-comp-default">FIJO</span>`;
            if (item.porcentaje && Number(item.porcentaje) > 0) {
              calculoText = `<span class="badge prest-comp-badge prest-comp-ej">${item.porcentaje}%</span>`;
            } else if (
              item.unidad_tributaria &&
              Number(item.unidad_tributaria) > 0
            ) {
              calculoText = `<span class="badge prest-comp-badge prest-comp-ar">${item.unidad_tributaria} U.T.</span>`;
            } else if (
              item.cantidad_salario &&
              Number(item.cantidad_salario) > 0
            ) {
              calculoText = `<span class="badge prest-comp-badge prest-comp-gn">${item.mensualidades || 1}m</span>`;
            }

            const oficioVal = (item.nro_oficio || "S/N").toUpperCase();
            const expedienteVal = (item.nro_expediente || "S/N").toUpperCase();

            const documentoHtml = `
              <div class="d-flex flex-column py-1" style="line-height: 1.25;">
                <div class="d-flex align-items-center mb-1 text-truncate" style="gap: 0.35rem;">
                  ${tipoBadge}
                  <span class="text-truncate font-weight-600" style="font-size: 0.8rem; color: #1e293b;" title="N° Oficio: ${oficioVal}">
                    ${oficioVal}
                  </span>
                </div>
                <div class="text-muted d-inline-flex align-items-center" style="font-size: 0.71rem;">
                  <span class="mr-1" style="color: #94a3b8;">Exp.</span>
                  <span class="text-truncate" style="color: #475569; font-weight: 500;" title="Expediente: ${expedienteVal}">${expedienteVal}</span>
                </div>
              </div>
            `;

            return {
              ...item,
              cedula: item.cedula || cedula,
              titularNombre: this.militarNombreCompleto || item.nombre_militar || "S/N",
              grado: this.militarGrado || item.grado_nombre || "",
              nombre: beneficiarioNom,
              oficio: oficioVal,
              expediente: expedienteVal,
              documentoFormat: documentoHtml,
              beneficiarioFormat: beneficiarioHtml,
              institucion: (
                item.desc_institucion ||
                item.institucion ||
                item.tribunal ||
                "N/A"
              ).toUpperCase(),
              autoridad: (
                item.cargo_autoridad ||
                item.autoridad ||
                "N/A"
              ).toUpperCase(),
              tipoFormat: tipoBadge,
              tipo: tipoName,
              calculoFormat: calculoText,
              montoFormat: `<span class="font-weight-bold" style="color: #0f172a; font-size: 0.85rem; font-variant-numeric: tabular-nums;">Bs. ${Number(item.total_monto || 0).toLocaleString("es-VE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>`,
              fecha: fechaStr,
              fechaDoc: fechaStr,
              estatusFormat: this.getStatusBadge(
                item.status_id || this.STATUS_ACTIVO,
              ),
              observacion: item.observacion || item.desc_embargo || "Sin observaciones",
            };
          });
        } else {
          this.lstMedidasID = [];
          this.historyTableData = [];
        }
        this.cdr.markForCheck();
      },
      error: (err: any) => {
        console.error("Error HTTP al consultar historial judicial", err);
      },
    });
  }

  // --- UTILIDADES DE FORMATO, BADGES Y SANITIZACIÓN ---
  public getStatusBadge(status: any): string {
    const s = String(status ?? "").trim().toUpperCase();
    if (s === this.STATUS_ACTIVO || s === "ACTIVO") {
      return `<span class="badge prest-status-badge prest-status-aprobado"><i class="fas fa-check-circle"></i> ACTIVO</span>`;
    }
    if (s === this.STATUS_SUSPENDIDA || s.includes("SUSPEND")) {
      return `<span class="badge prest-status-badge prest-status-pendiente"><i class="fas fa-pause-circle"></i> SUSPENDIDA</span>`;
    }
    if (s === this.STATUS_INACTIVO || s.includes("INACTIV")) {
      return `<span class="badge prest-status-badge prest-status-neutro"><i class="fas fa-ban"></i> INACTIVO</span>`;
    }
    if (
      s === this.STATUS_EJECUTADA ||
      s.includes("EJECUTAD") ||
      s.includes("PAGAD")
    ) {
      return `<span class="badge prest-status-badge prest-status-reversado"><i class="fas fa-check-double"></i> EJECUTADA</span>`;
    }
    return `<span class="badge prest-status-badge prest-status-neutro">${s || "N/D"}</span>`;
  }

  public getEstatusLabel(statusId: any): string {
    const s = String(statusId ?? "");
    if (s === this.STATUS_ACTIVO) return "ACTIVO";
    if (s === this.STATUS_INACTIVO) return "INACTIVO";
    if (s === this.STATUS_SUSPENDIDA) return "SUSPENDIDA";
    if (s === this.STATUS_EJECUTADA) return "EJECUTADA / PAGADA";
    return s || "N/D";
  }

  public getFormaPagoLabel(formaPagoId: any): string {
    const id = String(formaPagoId ?? "");
    if (id === "1") return "CHEQUE";
    if (id === "2") return "DEPÓSITO";
    if (id === "3") return "TRANSFERENCIA";
    return id || "N/D";
  }

  public getParentescoLabel(parentescoId: any): string {
    const map: Record<string, string> = {
      "1": "HIJO / HIJA",
      "2": "CÓNYUGE / ESPOSA(O)",
      "3": "PADRE / MADRE",
      "4": "CONCUBINA(O)",
      "5": "HERMANO / HERMANA",
      "6": "OTRO / TERCERO",
    };
    const key = String(parentescoId ?? "").trim();
    return map[key] || key || "N/D";
  }

  public formatCedula(cedula: any): string {
    if (!cedula) return "S/N";
    const str = String(cedula).trim();
    const match = str.match(/^([VvEeJjGgP-]+)?\s*(\d+)$/);
    if (match) {
      const prefix = match[1] ? match[1].toUpperCase() + "-" : "";
      return prefix + Number(match[2]).toLocaleString("de-DE");
    }
    return str;
  }

  public formatFechaDisplay(val: any): string {
    const iso = this.extraerFechaIso(val);
    if (!iso) return "N/A";
    const parts = iso.split("-");
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    return iso;
  }

  private extraerFechaIso(val: any): string {
    if (!val) return "";
    const str = String(val).trim();
    const base = str.split("T")[0].split(" ")[0];
    if (/^\d{4}-\d{2}-\d{2}$/.test(base)) {
      return base;
    }
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(base)) {
      const [dd, mm, yyyy] = base.split("/");
      return `${yyyy}-${mm}-${dd}`;
    }
    return base;
  }

  private esRespuestaErrorSandra(data: any): boolean {
    if (!data) return true;
    const msj = String(data?.msj || "");
    return (
      data?.tipo === 0 ||
      data?.tipo === 77 ||
      /error|pq:|violates|exception/i.test(msj)
    );
  }

  private sanitizarTextoSandra(val: any): string {
    return String(val || "")
      .replace(/documentaci[oó]n/gi, "recaudos")
      .replace(/documentos/gi, "soportes")
      .replace(/documento/gi, "oficio")
      .replace(/document/gi, "oficio")
      .replace(/\s+/g, " ")
      .trim();
  }
}

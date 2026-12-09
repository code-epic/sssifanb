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
  FORMAS_PAGO_JUDICIALES,
  ICatalogoItem,
  IEstadoVenezuela,
  IMedidaJudicial,
  IMedidaJudicialForm,
  MOTIVOS_JUDICIALES_FALLBACK,
  ModalidadCalculoMedida,
} from "src/app/core/models/prestaciones/medida-judicial.model";
import { MedidaJudicialPdfComponent } from "./pdf/medida-judicial-pdf.component";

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
  @ViewChild("medidaJudicialPdf")
  medidaJudicialPdf!: MedidaJudicialPdfComponent;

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
  public isGeneratingPdf: boolean = false;
  public isCloneMode: boolean = false;
  public lastSearchedCedula: string = "";

  // Cálculos PACE y situación del militar seleccionado
  public directivaData: any = null;
  public isLoadingSituacion: boolean = false;
  public calculosData: any = null;
  public isLoadingCalculos: boolean = false;
  private calculosSub?: Subscription;

  // Catálogos (Motivos Sandra + Formas de Pago + Geografía desde apicore)
  public lstMotivos: any[] = [];
  public readonly formasPagoCatalogo: ICatalogoItem[] = FORMAS_PAGO_JUDICIALES;
  public estadosCatalogo: ICatalogoItem[] = [];
  public ciudadesFiltradas: ICatalogoItem[] = [];
  public municipiosFiltrados: ICatalogoItem[] = [];
  public isLoadingEstados: boolean = false;
  public isLoadingCiudades: boolean = false;
  public isLoadingMunicipios: boolean = false;
  private usandoFallbackGeografico: boolean = false;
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
        width: "215px",
        cssClass: "px-2 py-1 align-middle",
      },
      {
        key: "beneficiarioNombreFormat",
        header: "Beneficiario",
        type: "html",
        align: "left",
        width: "185px",
        cssClass: "px-2 py-1 align-middle",
      },
      {
        key: "ciBeneficiarioFormat",
        header: "C.I.",
        type: "text",
        align: "center",
        width: "110px",
        cssClass: "px-2 py-1 align-middle font-weight-600 text-dark text-nowrap",
      },
      {
        key: "tipoFormat",
        header: "Medida",
        type: "html",
        align: "center",
        width: "85px",
        cssClass: "px-2 py-1 align-middle text-nowrap",
      },
      {
        key: "oficio",
        header: "Oficio",
        type: "text",
        align: "left",
        width: "125px",
        cssClass: "px-2 py-1 align-middle font-weight-600 text-dark text-nowrap",
      },
      {
        key: "expediente",
        header: "Expediente",
        type: "text",
        align: "left",
        width: "135px",
        cssClass: "px-2 py-1 align-middle text-muted text-nowrap",
      },
      {
        key: "fechaDoc",
        header: "Fecha Doc.",
        type: "text",
        align: "center",
        width: "95px",
        cssClass: "text-muted align-middle text-nowrap",
      },
      {
        key: "montoFormat",
        header: "Monto Total (Bs)",
        type: "html",
        align: "right",
        width: "125px",
        cssClass: "align-middle pr-3 text-nowrap",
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
        key: "tipoFormat",
        header: "Medida",
        type: "html",
        align: "center",
        width: "90px",
        cssClass: "px-2 py-1 align-middle text-nowrap",
      },
      {
        key: "oficio",
        header: "Oficio",
        type: "text",
        align: "left",
        width: "130px",
        cssClass: "px-2 py-1 align-middle font-weight-600 text-dark text-nowrap",
      },
      {
        key: "expediente",
        header: "Expediente",
        type: "text",
        align: "left",
        width: "135px",
        cssClass: "px-2 py-1 align-middle text-muted text-nowrap",
      },
      {
        key: "beneficiarioNombreFormat",
        header: "Beneficiario",
        type: "html",
        align: "left",
        width: "185px",
        cssClass: "px-2 py-1 align-middle",
      },
      {
        key: "ciBeneficiarioFormat",
        header: "C.I.",
        type: "text",
        align: "center",
        width: "115px",
        cssClass: "px-2 py-1 align-middle font-weight-600 text-dark text-nowrap",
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
        if (this.militarData && !this.puedeRegistrarNuevaMedida) {
          this.utilService.AlertMini(
            "top-end",
            "warning",
            "Militar Retirado",
            3500,
          );
        }
        this.cdr.markForCheck();
      }
    });

    this.getMotivosJudiciales();
    this.cargarEstados();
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
      this.directivaData = null;
      this.isLoadingSituacion = false;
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
            m?.descripcion || m?.desc_motivo || m?.nombre || m?.motivo || "",
          )
            .trim()
            .toUpperCase(),
        }))
        .filter((m) => m.id > 0 && m.nombre.length > 0);
      if (mapped.length > 0) return mapped;
    }
    return MOTIVOS_JUDICIALES_FALLBACK;
  }

  public cargarEstados(): void {
    this.isLoadingEstados = true;
    const payload = {
      funcion: environment.funcion.LISTAR_ESTADOS || "IPSFA_CEstados",
      parametros: "",
    };

    this.apiService.post("crud", payload).subscribe({
      next: (data: any) => {
        this.isLoadingEstados = false;
        console.log("[Judiciales][Geo] IPSFA_CEstados respuesta:", data);
        if (this.esRespuestaErrorSandra(data)) {
          console.error("[Judiciales][Geo] Error Sandra en IPSFA_CEstados:", data);
          this.usandoFallbackGeografico = true;
          this.estadosCatalogo = [];
          this.utilService.AlertMini(
            "top-end",
            "warning",
            String(
              data?.msj ||
                "No se pudo cargar IPSFA_CEstados desde Sandra Server.",
            ),
            4000,
          );
          this.cdr.detectChanges();
          return;
        }
        const raw: any[] = Array.isArray(data?.Cuerpo)
          ? data.Cuerpo
          : Array.isArray(data)
            ? data
            : [];
        const mapped = raw
          .map((e: any) => ({
            id: Number(e?.id ?? e?.id_estado ?? e?.codigo ?? 0),
            nombre: String(e?.nombre ?? e?.estado ?? e?.descripcion ?? "")
              .trim()
              .toUpperCase(),
          }))
          .filter((e) => e.id > 0 && e.nombre.length > 0)
          .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

        if (mapped.length > 0) {
          this.estadosCatalogo = mapped;
          this.usandoFallbackGeografico = false;
        } else {
          this.estadosCatalogo = [];
          this.usandoFallbackGeografico = true;
        }
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        console.error("[Judiciales][Geo] Error HTTP en IPSFA_CEstados:", err);
        this.isLoadingEstados = false;
        this.estadosCatalogo = [];
        this.usandoFallbackGeografico = true;
        this.utilService.AlertMini(
          "top-end",
          "error",
          "Error al consultar el catálogo de estados (IPSFA_CEstados).",
          4000,
        );
        this.cdr.detectChanges();
      },
    });
  }

  public onEstadoChange(
    nuevoEstadoId?: string | number,
    preservarCiudadId?: string,
    preservarMunicipioId?: string,
  ): void {
    if (nuevoEstadoId !== undefined && nuevoEstadoId !== null) {
      this.medidaForm.estado_id = String(nuevoEstadoId);
    }
    const estId = Number(this.medidaForm.estado_id || 0);
    this.medidaForm.ciudad_id = "";
    this.medidaForm.municipio_id = "";
    this.ciudadesFiltradas = [];
    this.municipiosFiltrados = [];

    if (!estId) {
      this.cdr.markForCheck();
      return;
    }

    if (this.usandoFallbackGeografico) {
      const est = CATALOGO_ESTADOS_VENEZUELA.find((e) => e.id === estId);
      this.ciudadesFiltradas = est ? est.ciudades : [];
      this.municipiosFiltrados = est ? est.municipios : [];
      this.medidaForm.ciudad_id =
        preservarCiudadId ||
        (this.ciudadesFiltradas.length === 1
          ? String(this.ciudadesFiltradas[0].id)
          : "");
      this.medidaForm.municipio_id =
        preservarMunicipioId ||
        (this.municipiosFiltrados.length === 1
          ? String(this.municipiosFiltrados[0].id)
          : "");
      this.cdr.markForCheck();
      return;
    }

    this.cargarCiudadesPorEstado(estId, preservarCiudadId, preservarMunicipioId);
  }

  public onCiudadChange(
    nuevaCiudadId?: string | number,
    preservarMunicipioId?: string,
  ): void {
    if (nuevaCiudadId !== undefined && nuevaCiudadId !== null) {
      this.medidaForm.ciudad_id = String(nuevaCiudadId);
    }
    const ciuId = Number(this.medidaForm.ciudad_id || 0);
    this.medidaForm.municipio_id = "";
    this.municipiosFiltrados = [];

    if (!ciuId) {
      this.cdr.markForCheck();
      return;
    }

    if (this.usandoFallbackGeografico) {
      const estId = Number(this.medidaForm.estado_id || 0);
      const est = CATALOGO_ESTADOS_VENEZUELA.find((e) => e.id === estId);
      this.municipiosFiltrados = est ? est.municipios : [];
      this.medidaForm.municipio_id =
        preservarMunicipioId ||
        (this.municipiosFiltrados.length === 1
          ? String(this.municipiosFiltrados[0].id)
          : "");
      this.cdr.markForCheck();
      return;
    }

    this.cargarMunicipiosPorCiudad(ciuId, preservarMunicipioId);
  }

  private cargarCiudadesPorEstado(
    estadoId: number,
    preservarCiudadId?: string,
    preservarMunicipioId?: string,
  ): void {
    this.isLoadingCiudades = true;
    const payload = {
      funcion: environment.funcion.LISTAR_CIUDADES || "IPSFA_CCiudades",
      parametros: String(estadoId),
    };

    this.apiService.post("crud", payload).subscribe({
      next: (data: any) => {
        this.isLoadingCiudades = false;
        console.log(`[Judiciales][Geo] IPSFA_CCiudades(${estadoId}) respuesta:`, data);
        if (Number(this.medidaForm.estado_id || 0) !== estadoId) return;
        if (this.esRespuestaErrorSandra(data)) {
          console.error("Error Sandra consultando IPSFA_CCiudades:", data);
          this.ciudadesFiltradas = [];
          this.utilService.AlertMini(
            "top-end",
            "warning",
            String(data?.msj || "No se pudieron consultar las ciudades del estado seleccionado."),
            3500,
          );
          this.cdr.markForCheck();
          return;
        }
        const raw: any[] = Array.isArray(data?.Cuerpo)
          ? data.Cuerpo
          : Array.isArray(data)
            ? data
            : [];
        const mapped = raw
          .map((c: any) => ({
            id: Number(c?.id ?? c?.id_ciudad ?? c?.codigo ?? 0),
            nombre: String(c?.nombre ?? c?.ciudad ?? c?.descripcion ?? "")
              .trim()
              .toUpperCase(),
          }))
          .filter((c) => c.id > 0 && c.nombre.length > 0)
          .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

        // Ocultar filas genéricas heredadas ("CIUDAD DE ...") cuando existan ciudades reales cargadas
        const reales = mapped.filter(
          (c) => !c.nombre.startsWith("CIUDAD DE "),
        );
        const finales = reales.length > 0 ? reales : mapped;

        this.ciudadesFiltradas = finales;
        let ciudadElegida = "";
        if (
          preservarCiudadId &&
          finales.some((c) => String(c.id) === String(preservarCiudadId))
        ) {
          ciudadElegida = String(preservarCiudadId);
        } else if (finales.length === 1) {
          ciudadElegida = String(finales[0].id);
        }

        if (ciudadElegida) {
          this.medidaForm.ciudad_id = ciudadElegida;
          this.cargarMunicipiosPorCiudad(
            Number(ciudadElegida),
            preservarMunicipioId,
          );
        }
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        console.warn("Error consultando IPSFA_CCiudades:", err);
        this.isLoadingCiudades = false;
        this.ciudadesFiltradas = [];
        this.cdr.markForCheck();
      },
    });
  }

  private cargarMunicipiosPorCiudad(
    ciudadId: number,
    preservarMunicipioId?: string,
  ): void {
    this.isLoadingMunicipios = true;
    const payload = {
      funcion: environment.funcion.LISTAR_MUNICIPIOS || "IPSFA_CMunicipios",
      parametros: String(ciudadId),
    };

    this.apiService.post("crud", payload).subscribe({
      next: (data: any) => {
        this.isLoadingMunicipios = false;
        console.log(`[Judiciales][Geo] IPSFA_CMunicipios(${ciudadId}) respuesta:`, data);
        if (Number(this.medidaForm.ciudad_id || 0) !== ciudadId) return;
        if (this.esRespuestaErrorSandra(data)) {
          console.error("Error Sandra consultando IPSFA_CMunicipios:", data);
          this.municipiosFiltrados = [];
          this.utilService.AlertMini(
            "top-end",
            "warning",
            String(data?.msj || "No se pudieron consultar los municipios de la ciudad seleccionada."),
            3500,
          );
          this.cdr.markForCheck();
          return;
        }
        const raw: any[] = Array.isArray(data?.Cuerpo)
          ? data.Cuerpo
          : Array.isArray(data)
            ? data
            : [];
        const mapped = raw
          .map((m: any) => ({
            id: Number(m?.id ?? m?.id_municipio ?? m?.codigo ?? 0),
            nombre: String(m?.nombre ?? m?.municipio ?? m?.descripcion ?? "")
              .trim()
              .toUpperCase(),
          }))
          .filter((m) => m.id > 0 && m.nombre.length > 0)
          .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

        this.municipiosFiltrados = mapped;
        if (
          preservarMunicipioId &&
          mapped.some((m) => String(m.id) === String(preservarMunicipioId))
        ) {
          this.medidaForm.municipio_id = String(preservarMunicipioId);
        } else if (mapped.length === 1) {
          this.medidaForm.municipio_id = String(mapped[0].id);
        }
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        console.warn("Error consultando IPSFA_CMunicipios:", err);
        this.isLoadingMunicipios = false;
        this.municipiosFiltrados = [];
        this.cdr.markForCheck();
      },
    });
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

  public get puedeRegistrarNuevaMedida(): boolean {
    if (!this.militarData || this.isLoadingSituacion) {
      return false;
    }
    const codigoActivo =
      this.prestacionesCfg?.estatusBeneficiarioActivo ?? 201;
    const statusId = this.codigoSituacionMilitar;

    // Opción A: si existe código de estatus en public.beneficiario (PACE),
    // habilita únicamente para código 201 (incluye Activos y Retirados sin finiquito cobrado).
    if (statusId > 0) {
      return statusId === codigoActivo;
    }

    // Respaldo mientras IPSFA_CBeneficiarioDirectivaID aún no devuelva status_id
    const sit = this.obtenerSituacionNormalizada();
    return sit === "ACT" || sit === "ACTIVO";
  }

  public get avisoRetiradoSinFiniquito(): string {
    if (!this.militarData || this.isLoadingSituacion || !this.puedeRegistrarNuevaMedida) {
      return "";
    }
    const sit = this.obtenerSituacionNormalizada();
    if (sit && sit !== "ACT" && sit !== "ACTIVO") {
      return `Militar en situación ${sit} sin finiquito cobrado (código 201). Puede registrar la medida judicial para su retención sobre prestaciones pendientes.`;
    }
    return "";
  }

  public get advertenciaSituacionMilitar(): string {
    if (!this.militarData || this.isLoadingSituacion) return "";
    if (!this.puedeRegistrarNuevaMedida) {
      const statusId = this.codigoSituacionMilitar;
      const sit = this.obtenerSituacionNormalizada();
      const detalle = statusId > 0
        ? ` (Código ${statusId}${sit ? " · " + sit : ""})`
        : sit
          ? ` (${sit})`
          : "";
      return `Militar Retirado${detalle}. Solo se permite registrar nuevas medidas judiciales a personal con estatus Activo en prestaciones (código 201).`;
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
          this.lstMedidas = this.ordenarMedidasPorFechaCreacion(data.Cuerpo);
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
      item.ci_beneficiario || item.cedula_beneficiario || "";
    const ciBeneficiarioDisplay = cedulaBeneficiario
      ? this.formatCedula(cedulaBeneficiario)
      : "S/N";

    const beneficiarioNombreHtml = `
      <div class="d-flex align-items-center py-1">
        <div class="rounded-circle d-flex align-items-center justify-content-center mr-2"
             style="width: 28px; height: 28px; min-width: 28px; background: #e6f4f3; color: #4a8b89; font-size: 0.7rem;">
          <i class="fas fa-user"></i>
        </div>
        <span class="text-truncate font-weight-600" style="font-size: 0.82rem; color: #1e293b;" title="${beneficiarioNom}">${beneficiarioNom}</span>
      </div>
    `;

    const oficioVal = (item.nro_oficio || "S/N").toUpperCase();
    const expedienteVal = (item.nro_expediente || "S/N").toUpperCase();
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
      beneficiarioNombreFormat: beneficiarioNombreHtml,
      ciBeneficiarioFormat: ciBeneficiarioDisplay,
      nombre: beneficiarioNom,
      oficio: oficioVal,
      expediente: expedienteVal,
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
    this.directivaData = null;
    this.isLoadingSituacion = false;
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
    this.isLoadingSituacion = true;
    this.isLoadingCalculos = true;
    this.prestacionesService.obtenerDirectivaId(cedula).subscribe({
      next: (dirData: any) => {
        const directivaObj = dirData?.Cuerpo?.[0] || null;
        this.directivaData = directivaObj;
        this.isLoadingSituacion = false;

        if (!this.puedeRegistrarNuevaMedida) {
          this.utilService.AlertMini(
            "top-end",
            "warning",
            "Militar Retirado",
            3500,
          );
        }
        this.cdr.markForCheck();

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
        this.directivaData = null;
        this.isLoadingSituacion = false;
        this.isLoadingCalculos = false;
        console.warn("No se pudo obtener directiva en Judiciales:", dirErr);
        if (!this.puedeRegistrarNuevaMedida) {
          this.utilService.AlertMini(
            "top-end",
            "warning",
            "Militar Retirado",
            3500,
          );
        }
        this.cdr.markForCheck();
      },
    });
  }

  // --- MODAL REGISTRO (WIZARD 4 PASOS) ---
  public solicitarMedida(): void {
    if (!this.puedeRegistrarNuevaMedida) {
      this.utilService.AlertMini(
        "top-end",
        "warning",
        "Militar Retirado",
        3500,
      );
      return;
    }
    this.isCloneMode = false;
    this.modalidadCalculo = "PORCENTAJE";
    this.ciudadesFiltradas = [];
    this.municipiosFiltrados = [];
    if (
      (this.estadosCatalogo.length === 0 || this.usandoFallbackGeografico) &&
      !this.isLoadingEstados
    ) {
      this.cargarEstados();
    }
    this.medidaForm = {
      tipo_medida_id: "",
      motivo_id: "",
      f_documento: "",
      nro_oficio: "",
      nro_expediente: "",
      desc_embargo: "",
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
      institucion: "",
      cargo_autoridad: "",
      ci_beneficiario: "",
      n_beneficiario: "",
      parentesco_id: "",
      ci_autorizado: "",
      n_autorizado: "",
    };
    this.currentModalStep = 1;
    this.modalService.open(this.modalSolicitar, {
      centered: true,
      size: "lg",
      windowClass: "pastel-modal modal-finiquito-wide",
    });
  }

  public abrirClonDesdeHistorial(row: any): void {
    if (!this.puedeRegistrarNuevaMedida) {
      this.utilService.AlertMini(
        "top-end",
        "warning",
        "Militar Retirado",
        3500,
      );
      return;
    }
    this.isCloneMode = true;
    this.medidaForm = {
      ...row,
      motivo_id: row?.motivo_id ? String(row.motivo_id) : "",
      tipo_medida_id: row?.tipo_medida_id ? String(row.tipo_medida_id) : "",
      forma_pago_id: row?.forma_pago_id ? String(row.forma_pago_id) : "",
      parentesco_id: row?.parentesco_id ? String(row.parentesco_id) : "",
      porcentaje: Number(row?.porcentaje) || 0,
      unidad_tributaria: Number(row?.unidad_tributaria) || 0,
      mensualidades: Number(row?.mensualidades) || 0,
      salario: Number(row?.cantidad_salario ?? row?.salario) || 0,
      cantidad_salario: Number(row?.cantidad_salario ?? row?.salario) || 0,
      total_monto: Number(row?.total_monto) || 0,
      f_documento: "",
      nro_oficio: "",
      status_id: Number(this.STATUS_ACTIVO),
    };

    // Limpiar cascada geográfica o disparar recarga si el registro trae estado_id
    this.ciudadesFiltradas = [];
    this.municipiosFiltrados = [];
    if (
      (this.estadosCatalogo.length === 0 || this.usandoFallbackGeografico) &&
      !this.isLoadingEstados
    ) {
      this.cargarEstados();
    }
    if (row?.estado_id) {
      this.medidaForm.estado_id = String(row.estado_id);
      this.onEstadoChange(
        String(row.estado_id),
        row?.ciudad_id ? String(row.ciudad_id) : "",
        row?.municipio_id ? String(row.municipio_id) : "",
      );
    } else {
      this.medidaForm.estado_id = "";
      this.medidaForm.ciudad_id = "";
      this.medidaForm.municipio_id = "";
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
    const cambioModalidad = this.modalidadCalculo !== modalidad;
    this.modalidadCalculo = modalidad;

    if (cambioModalidad) {
      // Al cambiar de modalidad de cálculo, reiniciar en 0 todos los valores y total_monto
      this.medidaForm.porcentaje = 0;
      this.medidaForm.unidad_tributaria = 0;
      this.medidaForm.salario = 0;
      this.medidaForm.cantidad_salario = 0;
      this.medidaForm.mensualidades = 0;
      this.medidaForm.total_monto = 0;
      return;
    }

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
      this.medidaForm.total_monto = Number(this.medidaForm.total_monto) || 0;
    }
  }

  public calcularPorPorcentaje(): void {
    let pct = Number(this.medidaForm.porcentaje);
    if (isNaN(pct) || pct < 0) pct = 0;
    if (pct > 100) pct = 100;
    this.medidaForm.porcentaje = pct;
    const base = this.baseCalculoPorcentaje;
    if (base > 0 && pct > 0) {
      this.medidaForm.total_monto = Number(((base * pct) / 100).toFixed(2));
    } else if (pct === 0) {
      this.medidaForm.total_monto = 0;
    }
  }

  public calcularMontoTotal(): void {
    const salRaw = Number(
      this.medidaForm.salario ?? this.medidaForm.cantidad_salario,
    );
    const menRaw = Number(this.medidaForm.mensualidades);
    const salario = isNaN(salRaw) || salRaw < 0 ? 0 : salRaw;
    const mensualidades = isNaN(menRaw) || menRaw < 0 ? 0 : menRaw;
    this.medidaForm.salario = salario;
    this.medidaForm.cantidad_salario = salario;
    this.medidaForm.mensualidades = mensualidades;
    this.medidaForm.total_monto = parseFloat(
      (salario * mensualidades).toFixed(2),
    );
  }

  public calcularPorUT(): void {
    const utRaw = Number(this.medidaForm.unidad_tributaria);
    const uts = isNaN(utRaw) || utRaw < 0 ? 0 : utRaw;
    this.medidaForm.unidad_tributaria = uts;
    if (uts > 0 && this.valorUTReferencia > 0) {
      this.medidaForm.total_monto = Number(
        (uts * this.valorUTReferencia).toFixed(2),
      );
    } else if (uts === 0) {
      this.medidaForm.total_monto = 0;
    }
  }

  public validarPaso(step: number): string | null {
    if (step === 1) {
      if (!this.medidaForm.tipo_medida_id) {
        return "Seleccione el Tipo de Medida Judicial.";
      }
      const fDocIso = this.extraerFechaIso(this.medidaForm.f_documento);
      if (!fDocIso || !/^\d{4}-\d{2}-\d{2}$/.test(fDocIso)) {
        return "Indique una Fecha de Documento válida (DD/MM/YYYY).";
      }
      if (!String(this.medidaForm.nro_oficio || "").trim()) {
        return "Ingrese el Número de Oficio.";
      }
      if (!String(this.medidaForm.nro_expediente || "").trim()) {
        return "Ingrese el Número de Expediente Judicial.";
      }
      if (!String(this.medidaForm.desc_embargo || "").trim()) {
        return "Ingrese la Descripción del Embargo / Mandato Judicial.";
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
      if (!String(this.medidaForm.cargo_autoridad || "").trim()) {
        return "Indique el Cargo de la Autoridad.";
      }
      if (!this.medidaForm.estado_id) {
        return "Seleccione el Estado correspondiente al órgano judicial.";
      }
      if (!this.medidaForm.ciudad_id) {
        return "Seleccione la Ciudad correspondiente al órgano judicial.";
      }
      if (!this.medidaForm.municipio_id) {
        return "Seleccione el Municipio correspondiente al órgano judicial.";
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
      const ciAut = String(this.medidaForm.ci_autorizado || "").trim();
      const nomAut = String(this.medidaForm.n_autorizado || "").trim();
      if ((ciAut && !nomAut) || (!ciAut && nomAut)) {
        return "Complete tanto la Cédula como el Nombre del Autorizado a Cobrar.";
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

  // --- IMPRESIÓN DE REPORTES PDF (Individual y Consolidado) ---
  public get usuarioActual(): string {
    return (
      this.loginService.Usuario?.usuario ||
      this.loginService.Usuario?.login ||
      this.loginService.Usuario?.id ||
      "SYSTEM"
    );
  }

  public async imprimirMedidaIndividual(medida: any): Promise<void> {
    if (!medida || this.isGeneratingPdf) return;
    if (!this.medidaJudicialPdf) {
      this.utilService.AlertMini(
        "top-end",
        "error",
        "No se pudo inicializar el generador de PDF.",
        3000,
      );
      return;
    }

    this.isGeneratingPdf = true;
    this.cdr.markForCheck();
    try {
      await this.medidaJudicialPdf.generarPDFMedidaIndividual(medida);
    } catch (err) {
      console.error("Error generando PDF individual de medida judicial:", err);
      this.utilService.AlertMini(
        "top-end",
        "error",
        "Ocurrió un error al generar la planilla PDF de la medida judicial.",
        3500,
      );
    } finally {
      this.isGeneratingPdf = false;
      this.cdr.markForCheck();
    }
  }

  public async imprimirReporteMedidas(): Promise<void> {
    if (this.isGeneratingPdf) return;
    const dataToPrint =
      this.mainTableData && this.mainTableData.length > 0
        ? this.mainTableData
        : this.masterData;
    if (!dataToPrint || dataToPrint.length === 0) {
      this.utilService.AlertMini(
        "top-end",
        "info",
        "No hay medidas judiciales en la bandeja para imprimir.",
        2800,
      );
      return;
    }
    if (!this.medidaJudicialPdf) {
      this.utilService.AlertMini(
        "top-end",
        "error",
        "No se pudo inicializar el generador de PDF.",
        3000,
      );
      return;
    }

    const estatusNombre =
      this.workflowTabs.find((t: any) => t.id === this.currentTabId)?.nombre ||
      "ACTIVO";

    this.isGeneratingPdf = true;
    this.cdr.markForCheck();
    try {
      await this.medidaJudicialPdf.generarPDFReporteMedidas(dataToPrint, {
        estatusNombre,
        filtroTipo: this.filtroTipo || "TODOS",
        fechaDesde: this.fechaDesde,
        fechaHasta: this.fechaHasta,
      });
    } catch (err) {
      console.error("Error generando PDF consolidado de medidas judiciales:", err);
      this.utilService.AlertMini(
        "top-end",
        "error",
        "Ocurrió un error al generar el reporte PDF de medidas judiciales.",
        3500,
      );
    } finally {
      this.isGeneratingPdf = false;
      this.cdr.markForCheck();
    }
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
      motivo_id:
        parseInt(
          String(
            this.medidaForm.motivo_id || this.motivosDisponibles[0]?.id || 1,
          ),
          10,
        ) || 1,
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

    if (this.militarData && !this.puedeRegistrarNuevaMedida) {
      this.utilService.AlertMini(
        "top-end",
        "warning",
        "Militar Retirado",
        3500,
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
          this.lstMedidasID = this.ordenarMedidasPorFechaCreacion(data.Cuerpo);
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
              item.ci_beneficiario || item.cedula_beneficiario || "";
            const ciBeneficiarioDisplay = cedulaBeneficiario
              ? this.formatCedula(cedulaBeneficiario)
              : "S/N";

            const beneficiarioNombreHtml = `
              <div class="d-flex align-items-center py-1">
                <div class="rounded-circle d-flex align-items-center justify-content-center mr-2"
                     style="width: 26px; height: 26px; min-width: 26px; background: #e6f4f3; color: #4a8b89; font-size: 0.68rem;">
                  <i class="fas fa-user"></i>
                </div>
                <span class="text-truncate font-weight-600" style="font-size: 0.81rem; color: #1e293b;" title="${beneficiarioNom}">${beneficiarioNom}</span>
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

            return {
              ...item,
              cedula: item.cedula || cedula,
              titularNombre: this.militarNombreCompleto || item.nombre_militar || "S/N",
              grado: this.militarGrado || item.grado_nombre || "",
              nombre: beneficiarioNom,
              oficio: oficioVal,
              expediente: expedienteVal,
              beneficiarioNombreFormat: beneficiarioNombreHtml,
              ciBeneficiarioFormat: ciBeneficiarioDisplay,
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
    const id = Number(formaPagoId ?? 0);
    const match = this.formasPagoCatalogo.find((fp) => fp.id === id);
    if (match) return match.nombre;
    return String(formaPagoId ?? "").trim() || "N/D";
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

  private ordenarMedidasPorFechaCreacion(lista: any[]): any[] {
    const toTimestamp = (val: any): number => {
      if (!val) return 0;
      const raw = String(val).trim();
      const parsed = Date.parse(raw);
      if (!isNaN(parsed)) return parsed;
      const iso = this.extraerFechaIso(raw);
      const parsedIso = Date.parse(iso);
      return isNaN(parsedIso) ? 0 : parsedIso;
    };

    return [...lista].sort((a: any, b: any) => {
      const ta = toTimestamp(a?.f_creacion ?? a?.f_documento);
      const tb = toTimestamp(b?.f_creacion ?? b?.f_documento);
      if (tb !== ta) return tb - ta;
      const da = toTimestamp(a?.f_documento);
      const db = toTimestamp(b?.f_documento);
      if (db !== da) return db - da;
      return (Number(b?.id) || 0) - (Number(a?.id) || 0);
    });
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

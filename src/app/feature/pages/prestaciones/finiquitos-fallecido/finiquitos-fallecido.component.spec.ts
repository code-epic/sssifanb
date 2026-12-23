import { of } from "rxjs";
import { environment } from "src/environments/environment";
import { FiniquitosFallecidoComponent } from "./finiquitos-fallecido.component";

describe("FiniquitosFallecidoComponent - cálculo y estatus", () => {
  function crearComponente(): FiniquitosFallecidoComponent {
    const apiService = jasmine.createSpyObj("ApiService", ["post"]);
    apiService.post.and.returnValue(of({ Cuerpo: [] }));

    const layoutService = jasmine.createSpyObj("LayoutService", [
      "toggleCards",
      "updateHeader",
    ]);
    const modalService = jasmine.createSpyObj("NgbModal", [
      "open",
      "dismissAll",
    ]);
    const prestacionesService: any = {
      calculos$: of(null),
      buscarMilitarPorCedula: () => of({}),
      consultarMovimientos: () => of({ Cuerpo: [] }),
      iniciarCalculosPrestaciones: () => of({}),
    };

    const loginService = {
      Usuario: { usuario: "TEST", cargo: "" },
    } as any;
    const cdr = {
      markForCheck: () => { },
      detectChanges: () => { },
    } as any;
    const utilService = jasmine.createSpyObj("UtilService", ["AlertMini"]);

    return new FiniquitosFallecidoComponent(
      apiService,
      layoutService,
      modalService,
      prestacionesService,
      loginService,
      cdr,
      utilService,
    );
  }

  it("no duplica la asignación cuando el depósito es cero", () => {
    const comp = crearComponente();
    comp.calculosData = {
      base: { asignacion_antiguedad: 1000, depositado_en_banco: 0 },
    };

    expect(comp.montoDiferencia).toBe(1000);
    expect(comp.montoNetoLiquidado).toBe(1000);
  });

  it("aplica intereses y deducciones sobre la asignación sin depósito", () => {
    const comp = crearComponente();
    comp.calculosData = {
      base: { asignacion_antiguedad: 1000, depositado_en_banco: 0 },
      movimientos: { embargos: 50 },
    };
    comp.ajusteIntereses = 50;
    comp.montoDeuda = 100;
    comp.montoRecuperar = 0;

    expect(comp.montoNetoLiquidado).toBe(900);
  });

  it("usa el depósito cuando es mayor que la asignación", () => {
    const comp = crearComponente();
    comp.calculosData = {
      base: { asignacion_antiguedad: 1000, depositado_en_banco: 1200 },
    };

    expect(comp.montoNetoLiquidado).toBe(1200);
  });

  it("suma solo la diferencia cuando la asignación supera el depósito", () => {
    const comp = crearComponente();
    comp.calculosData = {
      base: { asignacion_antiguedad: 1000, depositado_en_banco: 400 },
    };

    expect(comp.montoDiferencia).toBe(600);
    expect(comp.montoNetoLiquidado).toBe(1000);
  });

  it("nunca devuelve un neto negativo", () => {
    const comp = crearComponente();
    comp.calculosData = {
      base: { asignacion_antiguedad: 500, depositado_en_banco: 200 },
    };
    comp.montoDeuda = 800;

    expect(comp.montoNetoLiquidado).toBe(0);
  });

  it("guarda monto 0 cuando el neto es cero", () => {
    const comp = crearComponente();
    comp.calculosData = {
      base: { asignacion_antiguedad: 500, depositado_en_banco: 200 },
    };
    comp.montoDeuda = 800;
    comp.militarData = {
      persona: { datobasico: { cedula: "123", nombres: "ANA", apellidos: "PEREZ" } },
    };

    expect(comp.finiquitoData.monto).toBe(0);
  });

  it("envía el estatus 100 al aprobar", async () => {
    const comp = crearComponente();
    const api = (comp as any).apiService;
    (comp as any).loadPendingData = jasmine.createSpy("loadPendingData");
    api.post.calls.reset();

    await (comp as any).actualizarEstatusFiniquito("100", "99");

    expect(api.post).toHaveBeenCalledWith("crud", {
      funcion: environment.funcion.ACTUALIZAR_ORDEN,
      parametros: "100,-,99",
    });
  });

  it("sanea comas en la observación del rechazo", async () => {
    const comp = crearComponente();
    const api = (comp as any).apiService;
    (comp as any).loadPendingData = jasmine.createSpy("loadPendingData");
    api.post.calls.reset();

    await (comp as any).actualizarEstatusFiniquito(
      "102",
      "77",
      "Documento, ilegible",
    );

    expect(api.post).toHaveBeenCalledWith("crud", {
      funcion: environment.funcion.ACTUALIZAR_ORDEN,
      parametros: "102,soporte ilegible,77",
    });
  });

  it("muestra el badge REVERSADO para el estatus 103", () => {
    const comp = crearComponente();
    const badge = (comp as any).getStatusBadge("103");

    expect(badge).toContain("REVERSADO");
  });

  it("resuelve claves reales del Kernel PACE (embargo, comision_servicio, deposito_de_dias_adicionales, anticipo)", () => {
    const comp = crearComponente();
    comp.calculosData = {
      base: {
        asignacion_antiguedad: 1000,
        depositado_en_banco: 600,
        diferencia_asignacion: 400,
      },
      movimientos: {
        anticipo: 150,
        embargo: 50,
        comision_servicio: 100,
        deposito_de_garantias: 200,
        deposito_de_dias_adicionales: 80,
        monto_recuperado_activo: 30,
      },
    };

    expect(comp.totalEmbargos).toBe(50);
    expect(comp.comisionServicios).toBe(100);
    expect(comp.diasAdicionales).toBe(80);
    expect(comp.depositoGarantias).toBe(200);
    expect(comp.totalAnticipos).toBe(150);
    expect(comp.montoDiferencia).toBe(400);

    // Precarga montoRecuperar desde monto_recuperado_activo y persiste en finiquitoData
    comp.solicitarFiniquito();
    expect(comp.montoRecuperar).toBe(30);
    // haberes = 600 + 400 + 200 + 100 + 80 = 1380; deducciones = 150 + 50 + 30 = 230 => 1150
    expect(comp.montoNetoLiquidado).toBe(1150);
    expect(comp.finiquitoData.monto_recuperar).toBe(30);
  });

  it("actualiza allSelected en onMailboxSelectAll sin lanzar excepción", () => {
    const comp = crearComponente();
    comp.onMailboxSelectAll(true);
    expect(comp.allSelected).toBeTrue();
    comp.onMailboxSelectAll(false);
    expect(comp.allSelected).toBeFalse();
  });

  it("normaliza componentes FANB (incluido AV) y filtra exclusivamente por movimiento_id=12, componente y grado", () => {
    const comp = crearComponente();
    const api = (comp as any).apiService;
    api.post.and.returnValue(
      of({
        Cuerpo: [
          {
            movimiento_id: 12,
            estatus_orden: 101,
            nombre_anticipo: "PENDIENTE",
            cedula: "111",
            nombres_beneficiario: "JUAN",
            apellidos_beneficiario: "PEREZ",
            nombre_componente: "AVIACION MILITAR BOLIVARIANA",
            nombre_grado: "CORONEL",
            monto: 500,
          },
          {
            movimiento_id: 12,
            estatus_orden: 100,
            nombre_anticipo: "EJECUTADA",
            cedula: "222",
            nombres_beneficiario: "MARIA",
            apellidos_beneficiario: "GOMEZ",
            nombre_componente: "EJERCITO BOLIVARIANO",
            nombre_grado: "MAYOR",
            monto: 800,
          },
          {
            movimiento_id: 9,
            estatus_orden: 101,
            nombre_anticipo: "PENDIENTE",
            cedula: "333",
            nombres_beneficiario: "PEDRO",
            apellidos_beneficiario: "ORDINARIO",
            nombre_componente: "ARMADA BOLIVARIANA",
            nombre_grado: "CAPITAN",
            monto: 200,
          },
          {
            movimiento_id: 6,
            estatus_orden: 101,
            nombre_anticipo: "PENDIENTE",
            cedula: "444",
            nombres_beneficiario: "CARLOS",
            apellidos_beneficiario: "EMBARGO",
            nombre_componente: "GUARDIA NACIONAL BOLIVARIANA",
            nombre_grado: "TENIENTE",
            monto: 300,
          },
        ],
      }),
    );

    comp.loadPendingData();
    // Excluye movimiento_id = 9 (Finiquito ordinario) y 6 (Embargo); conserva solo Causa de Muerte (movimiento_id = 12)
    expect(comp.pendingTableData.length).toBe(2);
    expect(comp.gradosDisponibles).toEqual(["CORONEL", "MAYOR"]);
    expect((comp as any).getComponentBadge("AV")).toContain("AVIACIÓN");
    expect(comp.pendingTableData[1].estatusFormat).toContain("APROBADO");

    comp.filtroComponente = "AV";
    comp.aplicarFiltrosLocales();
    expect(comp.pendingTableData.length).toBe(1);
    expect(comp.pendingTableData[0].cedula).toBe("111");

    comp.filtroComponente = "";
    comp.filtroGrado = "MAYOR";
    comp.aplicarFiltrosLocales();
    expect(comp.pendingTableData.length).toBe(1);
    expect(comp.pendingTableData[0].cedula).toBe("222");
  });

  it("construye finiquitoData con tipo_id=1 y movimiento_id=12 (CAUSA DE MUERTE)", () => {
    const comp = crearComponente();
    comp.militarData = {
      persona: { datobasico: { cedula: "999", nombres: "LUIS", apellidos: "DIAZ" } },
    };
    comp.calculosData = {
      base: { asignacion_antiguedad: 1000, depositado_en_banco: 1000 },
    };

    const data = comp.finiquitoData;
    expect(data.tipo_id).toBe(1);
    expect(data.movimiento_id).toBe(12);
    expect(data.porcentaje).toBe(100);
    expect(data.tipoan).toBe(0);
  });

  it("inserta movimiento tipo_movimiento=12, status_id=280, motivo_id=41, partida_id=3 y cierra causante en 208 solo cuando NO quedan otros herederos pendientes", async () => {
    const comp = crearComponente();
    const api = (comp as any).apiService;
    (comp as any).loadPendingData = jasmine.createSpy("loadPendingData");
    api.post.calls.reset();

    comp.selectedMilitar = {
      id_operacion: 88,
      cedula_afiliado: "12345678",
      cedula_beneficiario: "22222222",
      monto: 2500.75,
      motivo: "CAUSA DE MUERTE / FALLECIMIENTO",
      partida: "4.07.01.01.99.06",
      f_retiro: "2026-12-05T00:00:00Z",
    };

    await comp.confirmarAprobacion();

    expect(api.post.calls.count()).toBe(4);
    expect(api.post.calls.argsFor(0)).toEqual([
      "crud",
      {
        funcion: environment.funcion.ACTUALIZAR_ORDEN,
        parametros: "100,-,88",
      },
    ]);
    const movCall = api.post.calls.argsFor(1);
    expect(movCall[0]).toBe("crud");
    expect(movCall[1].funcion).toBe(environment.funcion.INSERTAR_MOVIMIENTO);
    const movValores = JSON.parse(movCall[1].valores);
    expect(movValores.tipo_movimiento).toBe(12);
    expect(movValores.status_id).toBe(280);
    expect(movValores.motivo_id).toBe(41);
    expect(movValores.partida_id).toBe(3);
    expect(movValores.monto).toBe(2500.75);
    expect(movValores.codigo).toBe("88");

    expect(api.post.calls.argsFor(2)[1].funcion).toBe(
      environment.funcion.CONSULTAR_ORDENES,
    );

    expect(api.post.calls.argsFor(3)).toEqual([
      "crud",
      {
        funcion: environment.funcion.ACTUALIZAR_BENEFICIARIO_ESTATUS,
        parametros: "208,2026-12-05,FINIQUITO FALLECIDO APROBADO ORDEN 88,TEST,12345678",
      },
    ]);
  });

  it("NO bloquea ni cierra en 203 al causante cuando se aprueba un heredero pero quedan otros herederos pendientes en bandeja 101", async () => {
    const comp = crearComponente();
    const api = (comp as any).apiService;
    (comp as any).loadPendingData = jasmine.createSpy("loadPendingData");
    api.post.calls.reset();

    api.post.and.callFake((_ep: string, payload: any) => {
      if (payload?.funcion === environment.funcion.CONSULTAR_ORDENES) {
        return of({
          Cuerpo: [
            {
              id_operacion: 89,
              cedula_afiliado: "12345678",
              cedula_beneficiario: "33333333",
              movimiento_id: 12,
              motivo: "CAUSA DE MUERTE / FALLECIMIENTO",
            },
            {
              id_operacion: 90,
              cedula_afiliado: "12345678",
              cedula_beneficiario: "44444444",
              movimiento_id: 12,
              motivo: "CAUSA DE MUERTE / FALLECIMIENTO",
            },
          ],
        });
      }
      return of({ Cuerpo: [] });
    });

    comp.selectedMilitar = {
      id_operacion: 88,
      cedula_afiliado: "12345678",
      cedula_beneficiario: "22222222",
      monto: 1500,
      motivo: "CAUSA DE MUERTE / FALLECIMIENTO",
      f_retiro: "2026-12-05T00:00:00Z",
    };

    await comp.confirmarAprobacion();

    // Solo actualiza orden (100), inserta movimiento (12) y consulta pendientes (101); NO llama a ACTUALIZAR_BENEFICIARIO_ESTATUS (203)
    const funcionesLlamadas = api.post.calls
      .allArgs()
      .map((args: any[]) => args[1]?.funcion);
    expect(funcionesLlamadas).toEqual([
      environment.funcion.ACTUALIZAR_ORDEN,
      environment.funcion.INSERTAR_MOVIMIENTO,
      environment.funcion.CONSULTAR_ORDENES,
    ]);
    expect(funcionesLlamadas).not.toContain(
      environment.funcion.ACTUALIZAR_BENEFICIARIO_ESTATUS,
    );
  });

  it("rechaza la promesa si actualizarEstatusFiniquito recibe error SQL con HTTP 200", async () => {
    const comp = crearComponente();
    const api = (comp as any).apiService;
    api.post.and.returnValue(
      of({ msj: "Error ejecutando consulta: pq: violates constraint" }),
    );

    await expectAsync(
      (comp as any).actualizarEstatusFiniquito("100", "99"),
    ).toBeRejected();
  });

  it("revierte a estatus 101 si falla insertarMovimientoFiniquito tras aprobar", async () => {
    const comp = crearComponente();
    const api = (comp as any).apiService;
    (comp as any).loadPendingData = jasmine.createSpy("loadPendingData");
    api.post.calls.reset();

    let callIdx = 0;
    api.post.and.callFake(() => {
      callIdx++;
      if (callIdx === 2) {
        return of({ msj: "Error ejecutando consulta: pq: fk_movimiento" });
      }
      return of({ Cuerpo: [] });
    });

    comp.selectedMilitar = {
      id_operacion: 77,
      cedula_beneficiario: "12345678",
      monto: 1500,
    };

    await comp.confirmarAprobacion();

    expect(api.post.calls.count()).toBe(3);
    expect(api.post.calls.argsFor(2)).toEqual([
      "crud",
      {
        funcion: environment.funcion.ACTUALIZAR_ORDEN,
        parametros: "101,ROLLBACK_ERROR_MOVIMIENTO,77",
      },
    ]);
  });

  it("prioriza observ_ult_modificacion en pestañas Rechazados (102) y Reversados (103)", () => {
    const comp = crearComponente();
    const api = (comp as any).apiService;
    comp.currentTabId = "102";
    api.post.and.returnValue(
      of({
        Cuerpo: [
          {
            movimiento_id: 12,
            estatus_orden: 102,
            nombre_anticipo: "RECHAZADO",
            cedula: "555",
            nombres_beneficiario: "ANA",
            apellidos_beneficiario: "RUIZ",
            observacion: "LIQUIDACIÓN POR CAUSA DE MUERTE",
            observ_ult_modificacion: "Documentación Incompleta - Falta firma",
            monto: 900,
          },
        ],
      }),
    );

    comp.loadPendingData();
    expect(comp.pendingTableData[0].observacionFormat).toContain(
      "Documentación Incompleta - Falta firma",
    );
  });

  it("bloquea insertarFiniquito cuando montoNetoLiquidado es menor o igual a cero", () => {
    const comp = crearComponente();
    const api = (comp as any).apiService;
    api.post.calls.reset();

    comp.militarData = { cedula: "12345678" };
    comp.calculosData = {
      base: { asignacion_antiguedad: 100, depositado_en_banco: 100 },
      movimientos: { anticipo: 100 },
    };
    comp.motivoFiniquito = "RETIRO POR TIEMPO DE SERVICIO";

    comp.insertarFiniquito();
    expect(api.post).not.toHaveBeenCalled();
  });

  it("mapea el histórico consultando movimientos 12 y 9 con f_contable, concepto y estatus", () => {
    const comp = crearComponente();
    comp.searchCedula = "V-12.345.678";
    const consultarSpy = jasmine
      .createSpy("consultarMovimientos")
      .and.callFake((_ced: string, tipo: number) =>
        tipo === 12
          ? of({
              Cuerpo: [
                {
                  id: 42,
                  f_contable: "2026-03-15T00:00:00Z",
                  concepto: "FINIQUITO POR CAUSA DE MUERTE",
                  monto: 1250.5,
                  estatus: "APROBADO",
                },
              ],
            })
          : of({ Cuerpo: [] }),
      );
    (comp as any).prestacionesService.consultarMovimientos = consultarSpy;

    (comp as any).cargarMovimientos();
    expect(consultarSpy).toHaveBeenCalledWith("12345678", 12);
    expect(consultarSpy).toHaveBeenCalledWith("12345678", 9);
    expect(comp.historyTableData.length).toBe(1);
    expect(comp.historyTableData[0].idSolicitud).toBe("#FCP-42");
    expect(comp.historyTableData[0].fechaFormat).toBe("15/03/2026");
    expect(comp.historyTableData[0].motivo).toBe("FINIQUITO POR CAUSA DE MUERTE");
    expect(comp.historyTableData[0].estatusFormat).toContain("APROBADO");
  });

  it("reconoce estatus de tabla movimiento (280/ACTIVO y 281/ANULADO) en getStatusBadge", () => {
    const comp = crearComponente();
    expect((comp as any).getStatusBadge("280")).toContain("APROBADO");
    expect((comp as any).getStatusBadge("ACTIVO")).toContain("APROBADO");
    expect((comp as any).getStatusBadge("281")).toContain("REVERSADO");
    expect((comp as any).getStatusBadge("ANULADO")).toContain("REVERSADO");
  });

  it("reversa atómicamente con IPSFA_RMovimientos y falla si Cuerpo no retorna orden_id", async () => {
    const comp = crearComponente();
    const api = (comp as any).apiService;
    (comp as any).loadPendingData = jasmine.createSpy("loadPendingData");
    api.post.calls.reset();

    api.post.and.returnValue(of({ Cuerpo: [{ orden_id: 88 }] }));
    comp.selectedMilitar = { id_operacion: 88, cedula_afiliado: "12345678" };
    comp.motivoReversadoSelect = "Decisión Administrativa";
    comp.observacionReversado = "Oficio 01";

    await comp.confirmarReversar();

    expect(api.post.calls.argsFor(0)).toEqual([
      "crud",
      {
        funcion: environment.funcion.REVERSAR_MOVIMIENTOS,
        parametros: "88,Decisión Administrativa / Oficio 01,test_user",
      },
    ]);
    expect(api.post.calls.argsFor(1)).toEqual([
      "crud",
      {
        funcion: environment.funcion.ACTUALIZAR_BENEFICIARIO_ESTATUS,
        parametros: "201,1900-01-01,REVERSO FINIQUITO ORDEN 88,test_user,12345678",
      },
    ]);

    api.post.and.returnValue(of({ Cuerpo: [] }));
    await expectAsync(
      (comp as any).reversarMovimientoFiniquito("88", "Prueba"),
    ).toBeRejected();
  });

  it("bloquea finiquito duplicado si beneficiario está en 203, tiene movimiento activo o tiene orden pendiente 101", () => {
    const comp = crearComponente();
    const api = (comp as any).apiService;
    api.post.calls.reset();

    // 1. Bloqueo por estatus 203
    comp.militarData = { cedula: "12345678", status_id: 203 };
    comp.calculosData = { base: { asignacion_antiguedad: 1000, depositado_en_banco: 1000 } };
    comp.actualizarBloqueoFiniquito();
    expect(comp.finiquitoBloqueadoMotivo).toContain("203");
    comp.insertarFiniquito();
    expect(api.post).not.toHaveBeenCalled();

    // 2. Histórico con finiquito Reversado NO bloquea; con Aprobado SÍ bloquea
    comp.militarData = { cedula: "12345678", status_id: 201 };
    comp.searchCedula = "12345678";
    (comp as any).prestacionesService.consultarMovimientos = () =>
      of({ Cuerpo: [{ id: 1, monto: 500, estatus: "Reversado" }] });
    (comp as any).cargarMovimientos();
    expect(comp.finiquitoBloqueadoMotivo).toBe("");

    (comp as any).prestacionesService.consultarMovimientos = () =>
      of({ Cuerpo: [{ id: 2, monto: 500, estatus: "Aprobado" }] });
    (comp as any).cargarMovimientos();
    expect(comp.finiquitoBloqueadoMotivo).toContain("aprobado");

    // 3. Orden pendiente 101 con movimiento_id = 9 bloquea
    (comp as any).prestacionesService.consultarMovimientos = () =>
      of({ Cuerpo: [] });
    (comp as any).cargarMovimientos();
    api.post.and.returnValue(
      of({
        Cuerpo: [
          { id_operacion: 55, cedula_beneficiario: "12345678", movimiento_id: 9 },
        ],
      }),
    );
    (comp as any).verificarOrdenFiniquitoPendiente("12345678");
    expect(comp.finiquitoBloqueadoMotivo).toContain("#55");
  });

  it("habilita acciones PDF (actaFiniquito, cartaBanco, reversar) en pestaña 100 y abre modal de detalle al hacer clic en fila", async () => {
    const comp = crearComponente();
    const modal = (comp as any).modalService;
    const actaSpy = jasmine.createSpy("generarPDFActaFiniquito").and.resolveTo();
    const cartaSpy = jasmine.createSpy("generarPDFCartaBancoFiniquitos").and.resolveTo();
    comp.actaFiniquitoPdf = { generarPDFActaFiniquito: actaSpy } as any;
    comp.cartaBancoFiniquitoPdf = { generarPDFCartaBancoFiniquitos: cartaSpy } as any;

    comp.currentTabId = "100";
    comp.loadPendingData();
    const actionNames = (comp.pendingTableConfig.actions || []).map((a) => a.name);
    expect(actionNames).toEqual(["actaFiniquito", "cartaBanco", "reversar"]);

    const fila = { id_operacion: 10, cedula: "12345678", nombre: "TEST USER", monto: 500 };
    comp.onPendingRowClick(fila);
    expect(comp.selectedMilitar).toBe(fila);
    expect(modal.open).toHaveBeenCalled();

    await comp.generarActaFiniquito(fila);
    expect(actaSpy).toHaveBeenCalledWith(fila);

    comp.onTableSelectionChange([fila]);
    await comp.generarCartaBancoFiniquito();
    expect(cartaSpy).toHaveBeenCalledWith([fila]);
    expect(comp.formatFechaDetalle("1900-01-01")).toBe("N/A");
    expect(comp.formatFechaDetalle("2026-12-05")).toBe("05/12/2026");
  });

  it("genera desglose contable PACE (12, 10, 15, 16) al aprobar finiquito fallecido con ajustes", async () => {
    const comp = crearComponente();
    const api = (comp as any).apiService;
    api.post.calls.reset();

    const orden = {
      id_operacion: 91,
      cedula_beneficiario: "12345678",
      monto: 1000,
      intereses: 120,
      deuda: 80,
      monto_recuperar: 40,
    };

    const desglose = comp.construirDesgloseMovimientosFiniquito(orden, "91");
    expect(desglose.map((m) => m.tipo_movimiento)).toEqual([12, 10, 15, 16]);
    expect(desglose.map((m) => m.monto)).toEqual([1000, 120, 80, 40]);
    expect(desglose.every((m) => m.codigo === "91" && m.status_id === 280)).toBeTrue();

    await comp.insertarMovimientoFiniquito(orden, "91");
    expect(api.post.calls.count()).toBe(4);
  });

  it("prorratea herederos según Código Civil (Arts. 822–825), Comunidad Conyugal (50%+50%) y Art. 43 Ley Negro Primero, desglosando Capital Banco vs. Diferencia A.A.", async () => {
    const comp = crearComponente();
    const api = (comp as any).apiService;
    (comp as any).loadPendingData = jasmine.createSpy("loadPendingData");
    api.post.calls.reset();

    comp.militarData = {
      cedula: "10000001",
      situacion: "FCP",
      persona: { datobasico: { cedula: "10000001", nombres: "JUAN", apellidos: "PEREZ" } },
      familiar: [
        {
          parentesco: "EA",
          beneficio: true,
          persona: { datobasico: { cedula: "20000001", nombreprimero: "MARIA", apellidoprimero: "LOPEZ" } },
        },
        {
          parentesco: "HJ",
          beneficio: true,
          persona: { datobasico: { cedula: "30000001", nombreprimero: "CARLOS", apellidoprimero: "PEREZ" } },
        },
        {
          parentesco: "HJ",
          beneficio: true,
          persona: { datobasico: { cedula: "30000002", nombreprimero: "ANA", apellidoprimero: "PEREZ" } },
        },
        {
          parentesco: "PD",
          beneficio: true,
          persona: { datobasico: { cedula: "40000001", nombreprimero: "PEDRO", apellidoprimero: "PEREZ" } },
        },
      ],
    };
    comp.directivaData = { status_id: 201 };
    comp.calculosData = {
      base: { asignacion_antiguedad: 1000, depositado_en_banco: 600, diferencia_asignacion: 400 },
    };
    comp.motivoFiniquito = "CAUSA DE MUERTE / FALLECIMIENTO";
    comp.cargarHerederosDesdeMilitar();

    // 1. Por defecto -> Código Civil (Arts. 822–825): Hijos excluyen al Padre (0%); Cónyuge + 2 Hijos = 33.33, 33.33, 33.34
    expect(comp.reglaDistribucion).toBe("CODIGO_CIVIL");
    expect(comp.herederosDistribucion.map((h) => h.porcentaje)).toEqual([33.33, 33.33, 33.34, 0]);
    expect(comp.herederosDistribucion[3].excluidoPorOrdenSucesoral).toBeTrue();
    expect(comp.totalPorcentajeHerederos).toBe(100);
    expect(comp.totalCapitalBancoHerederos).toBe(600);
    expect(comp.totalDiferenciaAAHerederos).toBe(400);

    // 2. Código Civil + Comunidad Conyugal (50% + 50%): Cónyuge 66.67%, 2 Hijos 16.67% y 16.66%, Padre 0%
    comp.reglaDistribucion = "CODIGO_CIVIL_GANANCIALES";
    comp.onReglaDistribucionChange();
    expect(comp.herederosDistribucion.map((h) => h.porcentaje)).toEqual([66.67, 16.67, 16.66, 0]);
    expect(comp.totalPorcentajeHerederos).toBe(100);

    // 3. Sin hijos (desmarcar los 2 hijos) -> 2.do Orden Código Civil: Cónyuge 50%, Padre 50%
    comp.reglaDistribucion = "CODIGO_CIVIL";
    comp.herederosDistribucion[1].seleccionado = false;
    comp.herederosDistribucion[2].seleccionado = false;
    comp.onReglaDistribucionChange();
    expect(comp.herederosDistribucion.map((h) => h.porcentaje)).toEqual([50, 0, 0, 50]);
    expect(comp.herederosDistribucion[3].excluidoPorOrdenSucesoral).toBeFalse();

    // 4. Ley Negro Primero Art. 43 (60/20/20) con los 4 herederos seleccionados
    comp.herederosDistribucion[1].seleccionado = true;
    comp.herederosDistribucion[2].seleccionado = true;
    comp.reglaDistribucion = "LEY_NEGRO_PRIMERO_ART43";
    comp.onReglaDistribucionChange();
    expect(comp.herederosDistribucion.map((h) => h.porcentaje)).toEqual([60, 10, 10, 20]);

    // Redistribución proporcional Art. 43 al desmarcar Padre: Cónyuge 75%, Hijos 12.5% c/u
    comp.herederosDistribucion[3].seleccionado = false;
    comp.recalcularProrrateoHerederos();
    expect(comp.herederosDistribucion.map((h) => h.porcentaje)).toEqual([75, 12.5, 12.5, 0]);
    expect(comp.totalPorcentajeHerederos).toBe(100);

    // Sin cuenta 0102 cuando existe Diferencia A.A. > 0 -> bloquea emisión para proteger Nómina Patria
    await comp.insertarFiniquito();
    expect(api.post).not.toHaveBeenCalled();

    // Asignar cuentas Banco de Venezuela (0102, 20 dígitos) -> sincroniza public.familiar e inserta las 3 órdenes
    comp.herederosDistribucion[0].cuentaBancaria = "01020000000000000001";
    comp.herederosDistribucion[1].cuentaBancaria = "01020000000000000002";
    comp.herederosDistribucion[2].cuentaBancaria = "01020000000000000003";

    await comp.insertarFiniquito();
    const ordenCalls = api.post.calls
      .allArgs()
      .filter((a: any[]) => a[1]?.funcion === environment.funcion.INSERTAR_ORDEN);
    expect(ordenCalls.length).toBe(3);
    const orden0 = JSON.parse(ordenCalls[0][1].valores);
    expect(orden0.movimiento_id).toBe(12);
    expect(orden0.cedula_afiliado).toBe("10000001");
    expect(orden0.cedula_beneficiario).toBe("20000001");
    expect(orden0.monto).toBe(750);
    expect(orden0.observacion).toContain("BANCO: 450.00");
    expect(orden0.observacion).toContain("DIF.AA: 300.00");
  });

  it("preserva cedula_afiliado del causante en Causa de Muerte para movimiento y cierre de beneficiario", async () => {
    const comp = crearComponente();
    const api = (comp as any).apiService;
    api.post.and.returnValue(
      of({
        Cuerpo: [
          {
            id_operacion: 99,
            movimiento_id: 12,
            estatus_orden: 101,
            cedula: "10000001",
            cedula_beneficiario: "20000001",
            nombres_beneficiario: "MARIA",
            apellidos_beneficiario: "LOPEZ",
            monto: 750,
            f_retiro: "2026-12-05",
          },
        ],
      }),
    );

    comp.loadPendingData();
    const fila = comp.pendingTableData[0];
    expect(fila.cedula_afiliado).toBe("10000001");
    expect(fila.cedula).toBe("20000001");

    const mov = comp.construirMovimientoFiniquito(fila, "99");
    expect(mov.cedula).toBe("10000001");
    expect(mov.tipo_movimiento).toBe(12);
  });

  it("sanea coma, punto y coma y patrón XSSi104 ('document') en confirmarRechazo", async () => {
    const comp = crearComponente();
    const api = (comp as any).apiService;
    (comp as any).loadPendingData = jasmine.createSpy("loadPendingData");
    api.post.calls.reset();

    comp.selectedMilitar = { id_operacion: 66 };
    comp.motivoRechazoSelect = "Recaudos Incompletos";
    comp.observacionRechazo = "Falta documentación, acta; firma";

    await comp.confirmarRechazo();

    expect(api.post).toHaveBeenCalledWith("crud", {
      funcion: environment.funcion.ACTUALIZAR_ORDEN,
      parametros: "102,Recaudos Incompletos / Falta recaudos acta firma,66",
    });
  });

  it("filtra estrictamente por movimiento_id=12 en todas las bandejas (excluye ordinarios 9, 14 y anticipo 5 aunque mencionen HEREDERO o CAUSA DE MUERTE)", () => {
    const comp = crearComponente();
    const api = (comp as any).apiService;
    api.post.and.returnValue(
      of({
        Cuerpo: [
          { id_operacion: 1, movimiento_id: 12, cedula: "111", monto: 400 },
          {
            id_operacion: 2,
            movimiento_id: 9,
            cedula: "555",
            monto: 700,
            motivo: "CAUSA DE MUERTE / FALLECIMIENTO",
            observacion: "[HEREDERO HIJO(A) - 50%]",
          },
          {
            id_operacion: 3,
            movimiento_id: 14,
            cedula: "222",
            monto: 600,
            motivo: "RETIRO POR TIEMPO DE SERVICIO",
          },
          {
            id_operacion: 4,
            movimiento_id: 9,
            cedula: "444",
            monto: 500,
            motivo: "RETIRO POR TIEMPO DE SERVICIO",
          },
          { id_operacion: 5, movimiento_id: 5, cedula: "333", monto: 200 },
        ],
      }),
    );

    for (const tab of ["101", "100", "102", "103"]) {
      comp.currentTabId = tab;
      comp.loadPendingData();
      expect(comp.pendingTableData.length).toBe(1);
      expect(comp.pendingTableData.map((r) => r.cedula)).toEqual(["111"]);
    }

    const desgloseCM = comp.construirDesgloseMovimientosFiniquito(
      { id_operacion: 1, movimiento_id: 12, cedula_afiliado: "111", monto: 400 },
      "1",
    );
    expect(desgloseCM[0].tipo_movimiento).toBe(12);
  });

  it("bloquea finiquito fallecido para ACT/RCP y habilita únicamente para FCP y FSP con estatus 201 sin finiquito cobrado", () => {
    const comp = crearComponente();

    // 1. Militar ACTIVO (ACT, 201) -> bloqueado
    comp.militarData = { cedula: "12345678", situacion: "ACT" };
    comp.directivaData = { status_id: 201, f_retiro: null };
    comp.actualizarBloqueoFiniquito();
    expect(comp.finiquitoBloqueadoMotivo).toContain("FCP o FSP");
    expect(comp.avisoFallecidoSinFiniquito).toBe("");

    // 2. Militar RETIRADO no fallecido (RCP, 201) -> bloqueado
    comp.militarData = { cedula: "12345678", situacion: "RCP" };
    comp.directivaData = { status_id: 201, f_retiro: "2026-06-01T00:00:00Z" };
    comp.actualizarBloqueoFiniquito();
    expect(comp.finiquitoBloqueadoMotivo).toContain("FCP o FSP");
    expect(comp.avisoFallecidoSinFiniquito).toBe("");

    // 3. Militar FALLECIDO FCP sin finiquito cobrado (201) -> habilitado + aviso
    comp.militarData = { cedula: "12345678", situacion: "FCP" };
    comp.directivaData = { status_id: 201, f_retiro: "2026-06-01T00:00:00Z" };
    comp.actualizarBloqueoFiniquito();
    expect(comp.finiquitoBloqueadoMotivo).toBe("");
    expect(comp.avisoFallecidoSinFiniquito).toContain("FCP");
    expect(comp.avisoFallecidoSinFiniquito).toContain("201");

    // 4. Militar FALLECIDO FSP sin finiquito cobrado (201) -> habilitado + aviso
    comp.militarData = { cedula: "12345678", situacion: "FSP" };
    comp.actualizarBloqueoFiniquito();
    expect(comp.finiquitoBloqueadoMotivo).toBe("");
    expect(comp.avisoFallecidoSinFiniquito).toContain("FSP");

    // 5. Otro estatus distinto de 201 -> bloqueado
    comp.directivaData = { status_id: 205, f_retiro: "2026-06-01T00:00:00Z" };
    comp.actualizarBloqueoFiniquito();
    expect(comp.finiquitoBloqueadoMotivo).toContain("205");
  });

  it("permite al militar retirado finiquitado (203) consultar su histórico sin poder procesar nuevo finiquito", async () => {
    const comp = crearComponente();
    const api = (comp as any).apiService;
    const modal = (comp as any).modalService;
    api.post.calls.reset();

    comp.militarData = {
      cedula: "12345678",
      situacion: "RCP",
      persona: { datobasico: { cedula: "12345678", nombres: "CARLOS", apellidos: "PEREZ" } },
    };
    comp.directivaData = { status_id: 203, f_retiro: "2025-05-01T00:00:00Z" };
    comp.calculosData = { base: { asignacion_antiguedad: 1000, depositado_en_banco: 1000 } };
    comp.actualizarBloqueoFiniquito();

    expect(comp.finiquitoBloqueadoMotivo).toContain("203");

    // Puede abrir detalle desde el histórico
    const filaHist = { idSolicitud: "#FIN-10", monto: 1000, esAprobadoHistorico: true };
    comp.onHistoryRowClick(filaHist);
    expect(comp.selectedMilitar).toBe(filaHist);
    expect(modal.open).toHaveBeenCalled();

    // No puede insertar nuevo finiquito
    await comp.insertarFiniquito();
    expect(api.post).not.toHaveBeenCalled();
  });

  it("habilita columnas de estatus, acción ver en 102/103 y busca tanto por cédula del causante como del heredero", () => {
    const comp = crearComponente();
    const api = (comp as any).apiService;
    api.post.and.returnValue(
      of({
        Cuerpo: [
          {
            id_operacion: 70,
            movimiento_id: 12,
            estatus_orden: 102,
            cedula_afiliado: "10000001",
            cedula_beneficiario: "20000001",
            nombres_beneficiario: "LOURDES",
            apellidos_beneficiario: "PIMENTEL",
            motivo: "CAUSA DE MUERTE / FALLECIMIENTO",
            observ_ult_modificacion: "Falta acta",
            monto: 15000,
          },
          {
            id_operacion: 71,
            movimiento_id: 9,
            estatus_orden: 102,
            cedula_afiliado: "20178906",
            cedula_beneficiario: "6042160",
            nombres_beneficiario: "OMAIRA",
            apellidos_beneficiario: "CASTILLO",
            motivo: "SOLICITUD INICIAL DE FINIQUITO",
            observacion: "[HEREDERO MADRE - 50%]",
            monto: 5434.18,
          },
        ],
      }),
    );

    comp.currentTabId = "102";
    comp.loadPendingData();
    expect(comp.pendingTableData.length).toBe(1);
    expect((comp.pendingTableConfig.actions || []).map((a) => a.name)).toEqual(["ver"]);
    expect(comp.pendingTableConfig.columns.some((c) => c.key === "estatusFormat")).toBeTrue();

    // Búsqueda por cédula del causante encuentra al heredero
    comp.onMailboxSearch("10000001");
    expect(comp.pendingTableData.length).toBe(1);
  });

  it("resuelve motivo_id (41/10/9), partida_id (2/3), proyecto 98555, UE 3206 y bloquea estatus 208", () => {
    const comp = crearComponente();

    expect(comp.partidasPresupuestarias.map((p) => p.id)).toEqual([3, 2]);
    expect(comp.partidaPresupuestaria).toBe("4.07.01.01.99.06");
    expect(comp.proyecto).toBe("98555");
    expect(comp.unidadEjecutora).toBe("3206");

    // Cambiar motivo a Actos de Servicio sincroniza automáticamente partida 4.07.01.01.99.05 (id=2)
    comp.motivoFiniquito = "CAUSA DE MUERTE EN ACTOS DE SERVICIO";
    comp.onMotivoFiniquitoChange();
    expect(comp.partidaPresupuestaria).toBe("4.07.01.01.99.05");
    expect(comp.proyecto).toBe("98555");
    expect(comp.unidadEjecutora).toBe("3206");

    expect(
      comp.resolverMotivoIdMovimiento({ motivo: "CAUSA DE MUERTE EN ACTOS DE SERVICIO" }),
    ).toBe(10);
    expect(
      comp.resolverMotivoIdMovimiento({ motivo: "CAUSA DE MUERTE FUERA DE ACTOS DE SERVICIO" }),
    ).toBe(9);
    expect(
      comp.resolverMotivoIdMovimiento({ motivo: "CAUSA DE MUERTE / FALLECIMIENTO" }),
    ).toBe(41);

    expect(comp.resolverPartidaIdMovimiento({ partida: "4.07.01.01.99.05" })).toBe(2);
    expect(comp.resolverPartidaIdMovimiento({ partida: "4.07.01.01.99.06" })).toBe(3);

    // Causante ya cerrado en estatus 208 (Finiquito Fallecido) -> bloqueado
    comp.militarData = { cedula: "12345678", situacion: "FCP" };
    comp.directivaData = { status_id: 208, f_retiro: "2026-06-01T00:00:00Z" };
    comp.actualizarBloqueoFiniquito();
    expect(comp.finiquitoBloqueadoMotivo).toContain("208");
  });

  it("calcula indemnización con Resuelto (36M Actos / 24M Fuera), sincroniza partida y exige Nro. de Resuelto", async () => {
    const comp = crearComponente();
    const api = (comp as any).apiService;
    api.post.calls.reset();

    comp.militarData = {
      cedula: "12345678",
      situacion: "FCP",
      persona: { datobasico: { cedula: "12345678", nombres: "JOSE", apellidos: "RIVAS" } },
    };
    comp.directivaData = { status_id: 201, f_retiro: "2026-06-01T00:00:00Z" };
    comp.calculosData = {
      base: {
        asignacion_antiguedad: 1000,
        depositado_en_banco: 1000,
        sueldo_integral: 100,
      },
    };
    comp.actualizarBloqueoFiniquito();

    // Activa Resuelto -> por defecto Actos del Servicio (36 mensualidades = 3600) + partida 4.07.01.01.99.05
    comp.onToggleResueltoIndemnizacion(true);
    expect(comp.tipoIndemnizacion).toBe("ACTOS_SERVICIO");
    expect(comp.montoCausaMuerte).toBe(3600);
    expect(comp.montoNetoLiquidado).toBe(4600);
    expect(comp.partidaPresupuestaria).toBe("4.07.01.01.99.05");

    // Sin Nro. de Resuelto no debe permitir insertar
    comp.numeroResuelto = "";
    await comp.insertarFiniquito();
    expect(api.post).not.toHaveBeenCalled();

    // Cambiar a Fuera del Acto de Servicio (24 mensualidades = 2400) + partida 4.07.01.01.99.06
    comp.tipoIndemnizacion = "FUERA_SERVICIO";
    comp.onTipoIndemnizacionChange();
    comp.numeroResuelto = "RES-2026-045";
    expect(comp.montoCausaMuerte).toBe(2400);
    expect(comp.montoNetoLiquidado).toBe(3400);
    expect(comp.partidaPresupuestaria).toBe("4.07.01.01.99.06");
    expect(comp.finiquitoData.observacion).toContain("RES-2026-045");
    expect(comp.resolverMotivoIdMovimiento(comp.finiquitoData)).toBe(9);
  });

  it("submódulo Indemnizaciones habilita FCP en estatus 208, liquida solo indemnización y separa bandejas", () => {
    const comp = crearComponente();
    const api = (comp as any).apiService;
    api.post.and.returnValue(
      of({
        Cuerpo: [
          {
            id_operacion: 10,
            movimiento_id: 12,
            cedula: "111",
            motivo: "CAUSA DE MUERTE / FALLECIMIENTO",
            observacion: "LIQUIDACIÓN DEFINITIVA POR CAUSA DE MUERTE",
            monto: 5000,
          },
          {
            id_operacion: 11,
            movimiento_id: 12,
            cedula: "222",
            motivo: "INDEMNIZACION - MUERTE EN ACTOS DEL SERVICIO",
            observacion: "[INDEMNIZACION FAS · RESUELTO RES-009] Pago indemnización",
            monto: 3600,
          },
        ],
      }),
    );

    // En Finiquitos Fallecido solo ve orden 10
    comp.loadPendingData();
    expect(comp.pendingTableData.map((r) => r.cedula)).toEqual(["111"]);

    // Cambiar a Submódulo Indemnizaciones -> solo ve orden 11
    comp.cambiarSubmodulo("INDEMNIZACION");
    expect(comp.esSubmoduloIndemnizacion).toBeTrue();
    expect(comp.pendingTableData.map((r) => r.cedula)).toEqual(["222"]);

    // Causante FCP cerrado en 208 -> HABILITADO en Indemnizaciones (pero bloqueado para 203 retirado)
    comp.militarData = { cedula: "12345678", situacion: "FCP" };
    comp.directivaData = { status_id: 208, f_retiro: "2026-06-01T00:00:00Z" };
    comp.calculosData = {
      base: {
        asignacion_antiguedad: 10000,
        depositado_en_banco: 8000,
        sueldo_integral: 200,
      },
    };
    comp.actualizarBloqueoFiniquito();
    expect(comp.finiquitoBloqueadoMotivo).toBe("");
    // Neto solo corresponde a indemnización (200 * 36 = 7200), sin sumar los 10000 de antigüedad
    expect(comp.montoNetoLiquidado).toBe(7200);
    expect(comp.resolverMotivoIdMovimiento(comp.finiquitoData)).toBe(10);

    // Retirado ordinario 203 -> bloqueado en Indemnizaciones
    comp.directivaData = { status_id: 203 };
    comp.actualizarBloqueoFiniquito();
    expect(comp.finiquitoBloqueadoMotivo).toContain("203");
  });

  it("importa militar y familiares desde Afiliación hacia public.beneficiario y public.familiar en PACE", async () => {
    const comp = crearComponente();
    const api = (comp as any).apiService;
    api.post.calls.reset();
    api.post.and.returnValue(of({ tipo: 1, Cuerpo: [] }));

    comp.militarData = {
      cedula: "8198110",
      situacion: "FCP",
      componente: { abreviatura: "GN", descripcion: "GUARDIA NACIONAL" },
      grado: { id: 12, descripcion: "SARGENTO SEGUNDO" },
      fingreso: "13/12/1979",
      persona: {
        datobasico: {
          cedula: "8198110",
          nombreprimero: "OSCAR",
          nombresegundo: "JOSE",
          apellidoprimero: "MONSERRATTIA",
          sexo: "M",
        },
      },
      familiar: [
        {
          parentesco: "EA",
          beneficio: true,
          persona: {
            datobasico: {
              cedula: "9988776",
              nombreprimero: "MARIA",
              apellidoprimero: "PEREZ",
              sexo: "F",
            },
          },
        },
      ],
    };
    comp.beneficiarioNoExisteEnPace = true;
    comp.cargarHerederosDesdeMilitar();
    expect(comp.puedeImportarAPace).toBeTrue();
    expect(comp.familiaresPendientesImportarPace.length).toBe(1);

    await comp.importarDeAfiliacionAPace();

    const llamadas = api.post.calls.allArgs().map((a: any[]) => a[1]?.funcion);
    expect(llamadas).toContain(environment.funcion.INSERTAR_BENEFICIARIO_AFILIACION);
    expect(llamadas).toContain(environment.funcion.INSERTAR_FAMILIAR_PACE);
    expect(comp.beneficiarioNoExisteEnPace).toBeFalse();
    expect(comp.herederosDistribucion[0].registradoEnPace).toBeTrue();
  });

  it("agrega familiar con derecho no afiliado manualmente (evita duplicados y permite eliminar)", async () => {
    const comp = crearComponente();
    const api = (comp as any).apiService;
    api.post.calls.reset();
    api.post.and.returnValue(of({ tipo: 1 }));

    comp.militarData = {
      cedula: "12345678",
      situacion: "FCP",
      persona: { datobasico: { cedula: "12345678", nombres: "JOSE", apellidos: "RIVAS" } },
    };
    comp.calculosData = { base: { asignacion_antiguedad: 1000, depositado_en_banco: 1000 } };

    comp.nuevoFamiliarForm = {
      cedula: "25111222",
      nombres: "ELENA",
      apellidos: "RIVAS",
      parentescoCodigo: "HJ",
      sexo: "F",
      banco: "0102",
      cuentaBancaria: "01020123456789012345",
      porcentaje: 100,
      guardarEnPace: true,
    };

    await comp.agregarFamiliarNoAfiliado();

    expect(comp.herederosDistribucion.length).toBe(1);
    expect(comp.herederosDistribucion[0].esNoAfiliado).toBeTrue();
    expect(comp.herederosDistribucion[0].registradoEnPace).toBeTrue();
    expect(comp.herederosDistribucion[0].cuentaBancaria).toBe("01020123456789012345");
    expect(api.post).toHaveBeenCalledWith(
      "crud",
      jasmine.objectContaining({
        funcion: environment.funcion.INSERTAR_FAMILIAR_PACE,
      }),
    );

    // Intento duplicado debe ser rechazado
    await comp.agregarFamiliarNoAfiliado();
    expect(comp.herederosDistribucion.length).toBe(1);

    // Eliminar familiar agregado manualmente
    comp.eliminarFamiliarNoAfiliado("25111222");
    expect(comp.herederosDistribucion.length).toBe(0);
  });

  it("desglosa al aprobar asiento tipo_movimiento=14 con cédula del heredero para Nómina Patria y asiento 12 [CAPITAL BANCO]", () => {
    const comp = crearComponente();
    expect(comp.esCuentaPatriaValida("01020123456789012345")).toBeTrue();
    expect(comp.esCuentaPatriaValida("01340123456789012345")).toBeFalse();
    expect(comp.esCuentaPatriaValida("0102123")).toBeFalse();

    const ordenHeredero = {
      id_operacion: 501,
      movimiento_id: 12,
      cedula_afiliado: "10000001",
      cedula_beneficiario: "20000001",
      monto: 750,
      motivo: "CAUSA DE MUERTE / FALLECIMIENTO",
      partida: "4.07.01.01.99.06",
      observacion:
        "LIQUIDACIÓN DEFINITIVA [HEREDERO CÓNYUGE - 75% | BANCO: 450.00 | DIF.AA: 300.00]",
    };

    const asientos = comp.construirDesgloseMovimientosFiniquito(
      ordenHeredero,
      "501",
    );
    expect(asientos.length).toBe(2);

    // Asiento 1: Diferencia A.A. -> tipo_movimiento=14 a cédula del familiar heredero (Nómina Patria)
    expect(asientos[0].tipo_movimiento).toBe(14);
    expect(asientos[0].cedula).toBe("20000001");
    expect(asientos[0].monto).toBe(300);
    expect(asientos[0].status_id).toBe(280);
    expect(asientos[0].motivo_id).toBe(41);
    expect(asientos[0].partida_id).toBe(3);
    expect(asientos[0].codigo).toBe("501");

    // Asiento 2: Capital Banco -> tipo_movimiento=12 etiquetado [CAPITAL BANCO] (excluido de Patria)
    expect(asientos[1].tipo_movimiento).toBe(12);
    expect(asientos[1].cedula).toBe("10000001");
    expect(asientos[1].monto).toBe(450);
    expect(asientos[1].observaciones).toContain("[CAPITAL BANCO]");
    expect(asientos[1].codigo).toBe("501");
  });

  it("construye payloads e invoca los generadores PDF de Consultoría Jurídica, Diferencia A.A. y Hoja de Vida", async () => {
    const comp = crearComponente();
    comp.militarData = {
      cedula: "12345678",
      situacion: "FCP",
      grado: { descripcion: "MAYOR" },
      componente: { descripcion: "EJERCITO BOLIVARIANO" },
      fingreso: "1998-07-05",
      persona: {
        datobasico: {
          cedula: "12345678",
          nombrecompleto: "PEDRO ANTONIO PEREZ",
        },
      },
    };
    comp.calculosData = {
      base: {
        asignacion_antiguedad: 10000,
        depositado_en_banco: 6000,
        diferencia_asignacion: 4000,
        sueldo_integral: 200,
      },
    };
    comp.herederosDistribucion = [
      {
        cedula: "20000001",
        nombres: "ANA",
        apellidos: "PEREZ",
        nombreCompleto: "ANA PEREZ",
        parentescoCodigo: "EA",
        parentescoLabel: "CÓNYUGE",
        grupoLegal: "CONYUGE",
        seleccionado: true,
        porcentaje: 50,
        cuentaBancaria: "01020123456789012345",
      },
      {
        cedula: "30000001",
        nombres: "LUIS",
        apellidos: "PEREZ",
        nombreCompleto: "LUIS PEREZ",
        parentescoCodigo: "HJ",
        parentescoLabel: "HIJO(A)",
        grupoLegal: "HIJOS",
        seleccionado: true,
        porcentaje: 50,
        cuentaBancaria: "01020987654321098765",
      },
    ];
    comp.numeroResuelto = "RES-2026-777";

    const consultoriaSpy = jasmine.createSpyObj("ConsultoriaJuridicaFallecidoComponent", [
      "generarPDFConsultoriaJuridica",
    ]);
    consultoriaSpy.generarPDFConsultoriaJuridica.and.returnValue(Promise.resolve());
    comp.consultoriaJuridicaPdf = consultoriaSpy;

    const diferenciaSpy = jasmine.createSpyObj("DiferenciaAsignacionFallecidoComponent", [
      "generarPDFDiferenciaAsignacion",
    ]);
    diferenciaSpy.generarPDFDiferenciaAsignacion.and.returnValue(Promise.resolve());
    comp.diferenciaAsignacionPdf = diferenciaSpy;

    const hojaVidaSpy = jasmine.createSpyObj("HojaVidaComponent", [
      "generarPDFHojaDeVida",
    ]);
    hojaVidaSpy.generarPDFHojaDeVida.and.returnValue(Promise.resolve());
    comp.hojaVidaPdf = hojaVidaSpy;

    await comp.generarConsultoriaJuridica();
    expect(consultoriaSpy.generarPDFConsultoriaJuridica).toHaveBeenCalledTimes(1);
    const payloadCJ = consultoriaSpy.generarPDFConsultoriaJuridica.calls.first().args[0];
    expect(payloadCJ.numeroResuelto).toBe("RES-2026-777");
    expect(payloadCJ.proyecto).toBe("98555");
    expect(payloadCJ.unidadEjecutora).toBe("3206");
    expect(payloadCJ.herederos.length).toBe(2);
    expect(payloadCJ.herederos[0].montoCapitalBanco).toBe(3000);
    expect(payloadCJ.herederos[0].montoDiferenciaAA).toBe(2000);

    await comp.generarDiferenciaAsignacion();
    expect(diferenciaSpy.generarPDFDiferenciaAsignacion).toHaveBeenCalledTimes(1);
    const payloadDif = diferenciaSpy.generarPDFDiferenciaAsignacion.calls.first().args[0];
    expect(payloadDif.diferenciaAsignacion).toBe(4000);
    expect(payloadDif.partida).toBe("4.07.01.01.99.06");
    expect(payloadDif.herederos[1].cuentaBancaria).toBe("01020987654321098765");

    await comp.generarHojaVida();
    expect(hojaVidaSpy.generarPDFHojaDeVida).toHaveBeenCalledTimes(1);
    expect(hojaVidaSpy.militar).toBe(comp.militarData);
  });
});

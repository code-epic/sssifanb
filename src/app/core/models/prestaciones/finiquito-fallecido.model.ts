/**
 * Modelos, constantes normativas e interfaces del módulo Finiquitos Fallecido (FCP / FSP).
 * Marco legal: Decreto Ley Orgánica de Seguridad Social de la FANB (Ley Negro Primero)
 *   - Art. 43: Distribución a sobrevivientes (Cónyuge 60%, Hijos 20%, Padres 20% con redistribución proporcional).
 *   - Art. 57: Asignación de Antigüedad.
 *   - Art. 60 y 61: Indemnización por fallecimiento (36 mensualidades en actos de servicio / 24 fuera de actos).
 */

export type SituacionFallecidoPermitida = "FCP" | "FSP";

export type SubmoduloFallecido = "FINIQUITO" | "INDEMNIZACION";

export type TipoIndemnizacionFcp =
  | "NINGUNA"
  | "ACTOS_SERVICIO"
  | "FUERA_SERVICIO";

export interface IIndemnizacionFallecidoOption {
  id: Exclude<TipoIndemnizacionFcp, "NINGUNA">;
  motivoId: number;
  codigo: "FAS" | "FFS";
  motivoTexto: MotivoFallecimientoFcp;
  motivoIndemnizacion: string;
  etiqueta: string;
  mensualidades: 36 | 24;
  partidaId: number;
  baseLegal: string;
}

/**
 * Opciones oficiales de Indemnización por Fallecimiento (Ley Negro Primero Arts. 60 y 61):
 *  - ACTOS_SERVICIO: 36 mensualidades · motivo_id = 10 (FAS) · partida_id = 2 (4.07.01.01.99.05)
 *  - FUERA_SERVICIO: 24 mensualidades · motivo_id = 9  (FFS) · partida_id = 3 (4.07.01.01.99.06)
 */
export const OPCIONES_INDEMNIZACION_FCP: readonly IIndemnizacionFallecidoOption[] = [
  {
    id: "ACTOS_SERVICIO",
    motivoId: 10,
    codigo: "FAS",
    motivoTexto: "CAUSA DE MUERTE EN ACTOS DE SERVICIO",
    motivoIndemnizacion: "INDEMNIZACION - MUERTE EN ACTOS DEL SERVICIO",
    etiqueta: "Muerte en Actos del Servicio (36 mensualidades · Art. 60)",
    mensualidades: 36,
    partidaId: 2,
    baseLegal: "Art. 60 Ley Negro Primero",
  },
  {
    id: "FUERA_SERVICIO",
    motivoId: 9,
    codigo: "FFS",
    motivoTexto: "CAUSA DE MUERTE FUERA DE ACTOS DE SERVICIO",
    motivoIndemnizacion: "INDEMNIZACION - MUERTE FUERA DEL ACTO DE SERVICIO",
    etiqueta: "Muerte Fuera del Acto de Servicio (24 mensualidades · Art. 61)",
    mensualidades: 24,
    partidaId: 3,
    baseLegal: "Art. 61 Ley Negro Primero",
  },
];

export const SITUACIONES_FALLECIDO_PERMITIDAS: readonly SituacionFallecidoPermitida[] = [
  "FCP",
  "FSP",
];

export type GrupoLegalHeredero =
  | "CONYUGE"
  | "HIJOS"
  | "PADRES"
  | "HERMANOS"
  | "OTROS";

export type ReglaDistribucionSucesoral =
  | "CODIGO_CIVIL"
  | "CODIGO_CIVIL_GANANCIALES"
  | "LEY_NEGRO_PRIMERO_ART43";

export interface IReglaDistribucionOption {
  id: ReglaDistribucionSucesoral;
  etiqueta: string;
  descripcion: string;
  baseLegal: string;
}

export const REGLAS_DISTRIBUCION_SUCESORAL: readonly IReglaDistribucionOption[] = [
  {
    id: "CODIGO_CIVIL",
    etiqueta: "Código Civil (Arts. 822–825)",
    descripcion:
      "Orden excluyente: 1.º Hijos + Cónyuge en cuotas iguales (excluye Padres y Hermanos); 2.º Sin hijos: Cónyuge 50% y Padres 50%; 3.º Sin hijos ni padres: Cónyuge 50% y Hermanos 50%.",
    baseLegal: "Arts. 822–825 Código Civil de Venezuela",
  },
  {
    id: "CODIGO_CIVIL_GANANCIALES",
    etiqueta: "Código Civil + Comunidad Conyugal (50% + 50%)",
    descripcion:
      "50% gananciales para el Cónyuge + 50% caudal hereditario repartido por orden excluyente (Arts. 822–825 CC).",
    baseLegal: "Arts. 148, 822–825 Código Civil de Venezuela",
  },
  {
    id: "LEY_NEGRO_PRIMERO_ART43",
    etiqueta: "Ley Negro Primero (Art. 43 · 60/20/20)",
    descripcion:
      "Cónyuge 60%, Hijos 20% y Padres 20% concurrentes con redistribución proporcional automática.",
    baseLegal: "Art. 43 Ley Negro Primero",
  },
];

export const PORCENTAJES_ART_43: Readonly<
  Record<Exclude<GrupoLegalHeredero, "HERMANOS" | "OTROS">, number>
> = {
  CONYUGE: 60,
  HIJOS: 20,
  PADRES: 20,
};

export type MotivoFallecimientoFcp =
  | "CAUSA DE MUERTE / FALLECIMIENTO"
  | "CAUSA DE MUERTE EN ACTOS DE SERVICIO"
  | "CAUSA DE MUERTE FUERA DE ACTOS DE SERVICIO";

export interface IMotivoFallecimientoOption {
  motivoId: number;
  codigo: string;
  valor: MotivoFallecimientoFcp;
  etiqueta: string;
  baseLegal: string;
  partidaIdSugerida: number;
}

export interface IPartidaPresupuestariaFcp {
  id: number;
  codigo: string;
  descripcion: string;
  proyecto: string;
  unidadEjecutora: string;
}

/**
 * Partidas presupuestarias oficiales de MYDBPACE (public.partida, status_id = 310)
 * para Finiquitos por Fallecimiento / Causa de Muerte.
 */
export const PARTIDAS_FINIQUITO_FALLECIDO: readonly IPartidaPresupuestariaFcp[] = [
  {
    id: 3,
    codigo: "4.07.01.01.99.06",
    descripcion: "4.07.01.01.99.06 - A.A. Causa Muerte",
    proyecto: "98555",
    unidadEjecutora: "3206",
  },
  {
    id: 2,
    codigo: "4.07.01.01.99.05",
    descripcion: "4.07.01.01.99.05 - A.A. Muerte en Actos de Servicio",
    proyecto: "98555",
    unidadEjecutora: "3206",
  },
];

/**
 * Catálogo de motivos de fallecimiento vinculado a public.motivo (grupo MOVIMIENTO_FINIQUITO, status_id = 230):
 *  - 41 (FAL): FALLECIDO (Finiquito Fallecido general)
 *  - 10 (FAS): FALLECIMIENTO EN ACTO SERVICIO (36 mensualidades)
 *  -  9 (FFS): FALLECIMIENTO AFILIADO FUERA SERVICIO (24 mensualidades)
 */
export const MOTIVOS_FALLECIMIENTO_FCP: readonly IMotivoFallecimientoOption[] = [
  {
    motivoId: 41,
    codigo: "FAL",
    valor: "CAUSA DE MUERTE / FALLECIMIENTO",
    etiqueta: "FALLECIDO (CAUSA DE MUERTE - GENERAL)",
    baseLegal: "Art. 43 y Art. 57 Ley Negro Primero",
    partidaIdSugerida: 3,
  },
  {
    motivoId: 10,
    codigo: "FAS",
    valor: "CAUSA DE MUERTE EN ACTOS DE SERVICIO",
    etiqueta: "FALLECIMIENTO EN ACTOS DE SERVICIO (36 MENSUALIDADES)",
    baseLegal: "Art. 43 y Art. 60 Ley Negro Primero",
    partidaIdSugerida: 2,
  },
  {
    motivoId: 9,
    codigo: "FFS",
    valor: "CAUSA DE MUERTE FUERA DE ACTOS DE SERVICIO",
    etiqueta: "FALLECIMIENTO FUERA DE ACTOS DE SERVICIO (24 MENSUALIDADES)",
    baseLegal: "Art. 43 y Art. 61 Ley Negro Primero",
    partidaIdSugerida: 3,
  },
];

/**
 * Contrato DML para inserción de orden de pago por Causa de Muerte (IPSFA_IOrdenesDePago, movimiento_id = 12).
 * Preserva cedula_afiliado del causante militar y cedula_beneficiario del heredero legal.
 */
export interface IFiniquitoFallecidoOrden {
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

/**
 * Contrato DML para inserción de asiento contable PACE (IPSFA_IMovimientos, tipo_movimiento = 12 y ajustes 10/15/16).
 */
export interface IMovimientoFiniquitoFallecido {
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

/**
 * Representación de un familiar / heredero legal del militar causante para distribución sucesoral.
 */
export interface IHerederoFallecido {
  cedula: string;
  nombres: string;
  apellidos: string;
  nombreCompleto: string;
  parentescoCodigo: string;
  parentescoLabel: string;
  grupoLegal: GrupoLegalHeredero;
  seleccionado: boolean;
  porcentaje: number;
  montoAsignado?: number;
  montoCapitalBanco?: number;
  montoDiferenciaAA?: number;
  montoIndemnizacion?: number;
  excluidoPorOrdenSucesoral?: boolean;
  cuentaBancaria?: string;
  banco?: string;
  tipoCuenta?: string;
  sexo?: string;
  edoCivil?: string;
  fechaNacimiento?: string;
  autorizado?: string;
  nombreAutorizado?: string;
  esNoAfiliado?: boolean;
  registradoEnPace?: boolean;
}

export interface IParentescoHerederoOption {
  codigo: string;
  etiqueta: string;
  grupoLegal: GrupoLegalHeredero;
  parentescoPaceId: number;
}

export const PARENTESCOS_HEREDEROS_FCP: readonly IParentescoHerederoOption[] = [
  { codigo: "EA", etiqueta: "CÓNYUGE", grupoLegal: "CONYUGE", parentescoPaceId: 6 },
  { codigo: "HJ", etiqueta: "HIJO(A)", grupoLegal: "HIJOS", parentescoPaceId: 3 },
  { codigo: "PD", etiqueta: "PADRE", grupoLegal: "PADRES", parentescoPaceId: 1 },
  { codigo: "MD", etiqueta: "MADRE", grupoLegal: "PADRES", parentescoPaceId: 2 },
  { codigo: "HM", etiqueta: "HERMANO(A)", grupoLegal: "HERMANOS", parentescoPaceId: 4 },
  { codigo: "OT", etiqueta: "OTRO HEREDERO", grupoLegal: "OTROS", parentescoPaceId: 5 },
];

export interface INuevoFamiliarNoAfiliadoForm {
  cedula: string;
  nombres: string;
  apellidos: string;
  parentescoCodigo: string;
  sexo: string;
  banco: string;
  cuentaBancaria: string;
  porcentaje: number;
  guardarEnPace: boolean;
}

/**
 * Contrato DML 1:1 con public.beneficiario (MYDBPACE) para importar un militar desde Afiliación.
 */
export interface IBeneficiarioPaceInsert {
  cedula: string;
  nombres: string;
  apellidos: string;
  grado_id: number;
  componente_id: number;
  tiempo_servicio: number;
  fecha_ingreso: string;
  edo_civil: string;
  n_hijos: number;
  f_ult_ascenso: string;
  anio_reconocido: number;
  mes_reconocido: number;
  dia_reconocido: number;
  f_ingreso_sistema: string;
  f_retiro: string;
  f_retiro_efectiva: string;
  status_id: number;
  st_no_ascenso: number;
  numero_cuenta: string;
  st_profesion: number;
  sexo: string;
  f_creacion: string;
  usr_creacion: string;
  f_ult_modificacion: string;
  usr_modificacion: string;
  observ_ult_modificacion: string;
  motivo_paralizacion: string;
  f_reincorporacion: string;
  categoria: string;
  status: number;
  patterns: string;
}

/**
 * Contrato DML 1:1 con public.familiar (MYDBPACE) para importar familiares afiliados o registrar no afiliados.
 */
export interface IFamiliarPaceInsert {
  titular: string;
  cedula: string;
  nombres: string;
  apellidos: string;
  sexo: string;
  f_nacimiento: string;
  parentesco: string;
  edo_civil: string;
  f_defuncion: string;
  autorizado: string;
  tipo: string;
  banco: string;
  numero: string;
  situacion: string;
  estatus: number;
  motivo: string;
  f_ingreso: string;
  f_reincorporacion: string;
  porcentaje: number;
  nombre_autorizado: string;
  usr_creacion: string;
  f_creacion: string;
  f_ult_modificacion: string;
  usr_modificacion: string;
}

/**
 * Resumen consolidado de haberes y deducciones PACE a distribuir entre los sobrevivientes.
 */
export interface IResumenCalculoFcp {
  asignacionAntiguedad: number;
  depositadoBanco: number;
  diferenciaAsignacion: number;
  depositoGarantias: number;
  comisionServicios: number;
  diasAdicionales: number;
  montoCausaMuerte: number;
  totalAnticipos: number;
  totalEmbargos: number;
  ajusteIntereses: number;
  montoDeuda: number;
  montoRecuperar: number;
  montoNetoLiquidado: number;
}

/**
 * Resultado de validación de elegibilidad del militar causante (FCP / FSP con estatus 201).
 */
export interface IElegibilidadFcp {
  habilitado: boolean;
  esFallecidoAutorizado: boolean;
  codigoEstatus: number;
  situacion: string;
  motivoBloqueo: string;
  avisoInformativo: string;
}

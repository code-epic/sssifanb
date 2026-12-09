/**
 * Interfaz para la entidad Medida Judicial según esquema DML $values de IPSFA_IMedidasJudiciales
 */
export interface IMedidaJudicial {
  cargo_autoridad: string;
  unidad_tributaria: number; // int
  n_beneficiario: string;
  desc_institucion: string;
  ci_beneficiario: string;
  nro_oficio: string;
  cantidad_salario: number; // int
  n_autorizado: string;
  porcentaje: number; // int
  motivo_id: number; // int
  parentesco_id: number; // int
  municipio_id: number; // int
  nombre_autoridad: string;
  ci_autorizado: string;
  mensualidades: number; // int
  desc_embargo: string;
  observ_ult_modificacion: string;
  cedula: string;
  f_documento: string; // date: YYYY-MM-DD
  tipo_medida_id: number; // int
  total_monto: number; // dbl
  institucion: string;
  forma_pago_id: number; // int
  nro_expediente: string;
  status_id: number; // int
  usr_creacion: string;
  usr_modificacion: string;
  f_creacion: string; // date
  f_ult_modificacion: string; // date
}

export type ModalidadCalculoMedida =
  | "PORCENTAJE"
  | "MONTO_FIJO"
  | "SALARIOS"
  | "UT";

/**
 * Interfaz reactiva para el formulario del modal Determinación de Medida Judicial
 */
export interface IMedidaJudicialForm {
  tipo_medida_id?: string | number;
  motivo_id?: string | number;
  f_documento?: string;
  nro_oficio?: string;
  nro_expediente?: string;
  desc_embargo?: string;
  forma_pago_id?: string | number;
  porcentaje?: string | number;
  unidad_tributaria?: string | number;
  mensualidades?: string | number;
  salario?: string | number;
  cantidad_salario?: string | number;
  total_monto?: string | number;
  institucion?: string;
  desc_institucion?: string;
  nombre_autoridad?: string;
  cargo_autoridad?: string;
  estado_id?: string | number;
  ciudad_id?: string | number;
  municipio_id?: string | number;
  ci_beneficiario?: string;
  n_beneficiario?: string;
  parentesco_id?: string | number;
  ci_autorizado?: string;
  n_autorizado?: string;
  observ_ult_modificacion?: string;
  status_id?: string | number;
  cedula?: string;
  usr_creacion?: string;
  usr_modificacion?: string;
  [key: string]: any;
}

export interface ICatalogoItem {
  id: number;
  nombre: string;
}

export interface IEstadoVenezuela extends ICatalogoItem {
  ciudades: ICatalogoItem[];
  municipios: ICatalogoItem[];
}

/**
 * Catálogo geográfico de Venezuela para Tribunales / Autoridades Judiciales.
 * Preserva los IDs base históricos (Estados 1..4 y Municipios 1..4) para total
 * retrocompatibilidad con registros existentes en public.medida_judicial.
 */
export const CATALOGO_ESTADOS_VENEZUELA: IEstadoVenezuela[] = [
  {
    id: 1,
    nombre: "DISTRITO CAPITAL",
    ciudades: [{ id: 1, nombre: "CARACAS" }],
    municipios: [{ id: 1, nombre: "LIBERTADOR" }],
  },
  {
    id: 2,
    nombre: "MIRANDA",
    ciudades: [
      { id: 2, nombre: "LOS TEQUES" },
      { id: 21, nombre: "CARACAS (ESTE)" },
      { id: 22, nombre: "GUARENAS / GUATIRE" },
      { id: 23, nombre: "CHARALLAVE" },
    ],
    municipios: [
      { id: 2, nombre: "SUCRE" },
      { id: 3, nombre: "CHACAO" },
      { id: 4, nombre: "BARUTA" },
      { id: 5, nombre: "EL HATILLO" },
      { id: 6, nombre: "GUAICAIPURO" },
      { id: 7, nombre: "PLAZA" },
      { id: 8, nombre: "ZAMORA" },
    ],
  },
  {
    id: 3,
    nombre: "ARAGUA",
    ciudades: [
      { id: 3, nombre: "MARACAY" },
      { id: 31, nombre: "TURMERO" },
      { id: 32, nombre: "LA VICTORIA" },
    ],
    municipios: [
      { id: 9, nombre: "GIRARDOT" },
      { id: 10, nombre: "SANTIAGO MARIÑO" },
      { id: 11, nombre: "JOSÉ FÉLIX RIBAS" },
      { id: 12, nombre: "MARIO BRICEÑO IRAGORRY" },
    ],
  },
  {
    id: 4,
    nombre: "CARABOBO",
    ciudades: [
      { id: 4, nombre: "VALENCIA" },
      { id: 41, nombre: "PUERTO CABELLO" },
      { id: 42, nombre: "GUACARA" },
    ],
    municipios: [
      { id: 13, nombre: "VALENCIA" },
      { id: 14, nombre: "NAGUANAGUA" },
      { id: 15, nombre: "SAN DIEGO" },
      { id: 16, nombre: "PUERTO CABELLO" },
      { id: 17, nombre: "GUACARA" },
    ],
  },
  {
    id: 5,
    nombre: "ANZOÁTEGUI",
    ciudades: [
      { id: 51, nombre: "BARCELONA" },
      { id: 52, nombre: "PUERTO LA CRUZ" },
      { id: 53, nombre: "EL TIGRE" },
    ],
    municipios: [
      { id: 18, nombre: "SIMÓN BOLÍVAR" },
      { id: 19, nombre: "JUAN ANTONIO SOTILLO" },
      { id: 20, nombre: "DIEGO BAUTISTA URBANEJA" },
      { id: 21, nombre: "SIMÓN RODRÍGUEZ" },
    ],
  },
  {
    id: 6,
    nombre: "APURE",
    ciudades: [{ id: 61, nombre: "SAN FERNANDO DE APURE" }],
    municipios: [
      { id: 22, nombre: "SAN FERNANDO" },
      { id: 23, nombre: "PÁEZ" },
    ],
  },
  {
    id: 7,
    nombre: "AMAZONAS",
    ciudades: [{ id: 71, nombre: "PUERTO AYACUCHO" }],
    municipios: [{ id: 24, nombre: "ATURES" }],
  },
  {
    id: 8,
    nombre: "BARINAS",
    ciudades: [{ id: 81, nombre: "BARINAS" }],
    municipios: [{ id: 25, nombre: "BARINAS" }],
  },
  {
    id: 9,
    nombre: "BOLÍVAR",
    ciudades: [
      { id: 91, nombre: "CIUDAD BOLÍVAR" },
      { id: 92, nombre: "CIUDAD GUAYANA" },
    ],
    municipios: [
      { id: 26, nombre: "ANGOSTURA DEL ORINOCO" },
      { id: 27, nombre: "CARONÍ" },
    ],
  },
  {
    id: 10,
    nombre: "COJEDES",
    ciudades: [{ id: 101, nombre: "SAN CARLOS" }],
    municipios: [{ id: 28, nombre: "EZEQUIEL ZAMORA" }],
  },
  {
    id: 11,
    nombre: "DELTA AMACURO",
    ciudades: [{ id: 111, nombre: "TUCUPITA" }],
    municipios: [{ id: 29, nombre: "TUCUPITA" }],
  },
  {
    id: 12,
    nombre: "FALCÓN",
    ciudades: [
      { id: 121, nombre: "CORO" },
      { id: 122, nombre: "PUNTO FIJO" },
    ],
    municipios: [
      { id: 30, nombre: "MIRANDA" },
      { id: 31, nombre: "CARIRUBANA" },
    ],
  },
  {
    id: 13,
    nombre: "GUÁRICO",
    ciudades: [
      { id: 131, nombre: "SAN JUAN DE LOS MORROS" },
      { id: 132, nombre: "CALABOZO" },
    ],
    municipios: [
      { id: 32, nombre: "JUAN GERMÁN ROSCIO" },
      { id: 33, nombre: "FRANCISCO DE MIRANDA" },
    ],
  },
  {
    id: 14,
    nombre: "LA GUAIRA",
    ciudades: [{ id: 141, nombre: "LA GUAIRA" }],
    municipios: [{ id: 34, nombre: "VARGAS" }],
  },
  {
    id: 15,
    nombre: "LARA",
    ciudades: [
      { id: 151, nombre: "BARQUISIMETO" },
      { id: 152, nombre: "CABUDARE" },
    ],
    municipios: [
      { id: 35, nombre: "IRIBARREN" },
      { id: 36, nombre: "PALAVECINO" },
    ],
  },
  {
    id: 16,
    nombre: "MÉRIDA",
    ciudades: [{ id: 161, nombre: "MÉRIDA" }],
    municipios: [{ id: 37, nombre: "LIBERTADOR (MÉRIDA)" }],
  },
  {
    id: 17,
    nombre: "MONAGAS",
    ciudades: [{ id: 171, nombre: "MATURÍN" }],
    municipios: [{ id: 38, nombre: "MATURÍN" }],
  },
  {
    id: 18,
    nombre: "NUEVA ESPARTA",
    ciudades: [
      { id: 181, nombre: "LA ASUNCIÓN" },
      { id: 182, nombre: "PORLAMAR" },
    ],
    municipios: [
      { id: 39, nombre: "ARISMENDI" },
      { id: 40, nombre: "MARIÑO" },
    ],
  },
  {
    id: 19,
    nombre: "PORTUGUESA",
    ciudades: [
      { id: 191, nombre: "GUANARE" },
      { id: 192, nombre: "ACARIGUA" },
    ],
    municipios: [
      { id: 41, nombre: "GUANARE" },
      { id: 42, nombre: "PÁEZ (PORTUGUESA)" },
    ],
  },
  {
    id: 20,
    nombre: "SUCRE",
    ciudades: [
      { id: 201, nombre: "CUMANÁ" },
      { id: 202, nombre: "CARÚPANO" },
    ],
    municipios: [
      { id: 43, nombre: "SUCRE (CUMANÁ)" },
      { id: 44, nombre: "BERMÚDEZ" },
    ],
  },
  {
    id: 21,
    nombre: "TÁCHIRA",
    ciudades: [{ id: 211, nombre: "SAN CRISTÓBAL" }],
    municipios: [{ id: 45, nombre: "SAN CRISTÓBAL" }],
  },
  {
    id: 22,
    nombre: "TRUJILLO",
    ciudades: [
      { id: 221, nombre: "TRUJILLO" },
      { id: 222, nombre: "VALERA" },
    ],
    municipios: [
      { id: 46, nombre: "TRUJILLO" },
      { id: 47, nombre: "VALERA" },
    ],
  },
  {
    id: 23,
    nombre: "YARACUY",
    ciudades: [{ id: 231, nombre: "SAN FELIPE" }],
    municipios: [{ id: 48, nombre: "SAN FELIPE" }],
  },
  {
    id: 24,
    nombre: "ZULIA",
    ciudades: [
      { id: 241, nombre: "MARACAIBO" },
      { id: 242, nombre: "SAN FRANCISCO" },
      { id: 243, nombre: "CABIMAS" },
    ],
    municipios: [
      { id: 49, nombre: "MARACAIBO" },
      { id: 50, nombre: "SAN FRANCISCO" },
      { id: 51, nombre: "CABIMAS" },
    ],
  },
];

export const FORMAS_PAGO_JUDICIALES: ICatalogoItem[] = [
  { id: 1, nombre: "CHEQUE" },
  { id: 2, nombre: "DEPÓSITO" },
  { id: 3, nombre: "EFECTIVO" },
  { id: 4, nombre: "CHEQUE DE GERENCIA" },
  { id: 5, nombre: "TRANSFERENCIA" },
];

export const MOTIVOS_JUDICIALES_FALLBACK: ICatalogoItem[] = [
  { id: 1, nombre: "OBLIGACIÓN DE MANUTENCIÓN (LOPNNA)" },
  { id: 2, nombre: "PENSIÓN ALIMENTARIA / ALIMENTOS" },
  { id: 3, nombre: "LIQUIDACIÓN DE COMUNIDAD CONYUGAL" },
  { id: 4, nombre: "EMBARGO EJECUTIVO / PREVENTIVO" },
  { id: 5, nombre: "OTRO MANDATO JUDICIAL" },
];

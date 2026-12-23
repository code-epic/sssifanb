/**
 * Constantes institucionales de membrete y firmantes para todos los reportes PDF
 * y Puntos de Cuenta del módulo de Prestaciones (Gerencia BYSS · IPSFA).
 */

export interface IMembreteLineaPdf {
  text: string;
  bold?: boolean;
  fontSize?: number;
  color?: string;
}

export const MEMBRETE_PRESTACIONES_BYSS: readonly IMembreteLineaPdf[] = [
  {
    text: "REPÚBLICA BOLIVARIANA DE VENEZUELA",
    bold: true,
    fontSize: 8,
  },
  {
    text: "MINISTERIO DEL PODER POPULAR PARA LA DEFENSA",
    fontSize: 8,
  },
  {
    text: "VICEMINISTERIO DE SALUD Y BIENESTAR SOCIAL PARA LA DEFENSA",
    fontSize: 8,
  },
  {
    text: "INSTITUTO DE PREVISIÓN SOCIAL DE LA FUERZA ARMADA NACIONAL BOLIVARIANA",
    bold: true,
    fontSize: 8,
  },
  {
    text: "GERENCIA DE BIENESTAR Y SEGURIDAD SOCIAL",
    bold: true,
    fontSize: 8,
  },
];

export const FIRMANTES_PRESTACIONES_BYSS = {
  gerenteByssNombre: "TCNEL. JOSÉ TRINIDAD DORANTE",
  gerenteByssCargo: "GERENTE DE BIENESTAR Y SEGURIDAD SOCIAL",
  jefeDptoFideicomisoNombre: "MAY MARIELA DEL CARMEN GRATERON MORON",
  jefeDptoFideicomisoCargo: "JEFE DEL DPTO. DE FIDEICOMISO",
  presidenteNombre: "CESAR AUGUSTO FEBRES CABELLO",
  presidenteGrado: "GENERAL DE DIVISIÓN",
  presidenteCargo: "PRESIDENTE DEL I.P.S.F.A.N.B.",
} as const;

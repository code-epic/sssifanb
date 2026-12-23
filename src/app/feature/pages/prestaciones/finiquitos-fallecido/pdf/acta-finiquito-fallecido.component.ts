import { Component, Input, inject } from "@angular/core";
import { CommonModule } from "@angular/common";
import { PdfLayoutBase } from "../../../afiliacion/identificacion/pdf/pdf-layout-base.component";
import * as pdfMake from "pdfmake/build/pdfmake";
import { Sha256Service } from "src/app/core/services/util/sha256";
import { MEMBRETE_PRESTACIONES_BYSS } from "../../prestaciones-pdf.constants";

@Component({
  selector: "app-acta-finiquito-fallecido",
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="d-none">
      <!-- Logic component for Acta / Planilla de Finiquito PDF generation -->
    </div>
  `,
})
export class ActaFiniquitoFallecidoComponent extends PdfLayoutBase {
  private sha256 = inject(Sha256Service);

  @Input() public usuario: string = "";

  public async generarPDFActaFiniquito(orden: any): Promise<void> {
    if (!orden) return;

    const cedulaRaw = String(
      orden.cedula_beneficiario ||
      orden.cedula_afiliado ||
      orden.cedula ||
      "",
    ).trim();
    const orderId = String(orden.id_operacion || orden.id || "S/N").trim();
    const docId = `finiquito-${orderId}-${cedulaRaw}-${Date.now()}`;
    const hashId = await this.sha256.hash(docId);
    const nroRef = hashId.substring(0, 6).toUpperCase();

    const qrPayload = {
      id: hashId,
      ruta: `https://sssifanb.ipsfa.gob.ve/validar/finiquito/${nroRef}`,
      tipo: "png",
    };

    const [logoImg, qrImg, firmaImg, selloImg] = await Promise.all([
      this.loadLogo(),
      this.loadQRBase64(qrPayload),
      this.loadFirma(),
      this.loadSello(),
    ]);

    const bodyContent = this.buildActaBody(orden, nroRef);

    const docDefinition = await this.buildDocDefinition({
      logoImg,
      photoImg: "",
      hidePhoto: true,
      pageOrientation: "portrait",
      qrImg,
      firmaImg,
      selloImg,
      headerLines: MEMBRETE_PRESTACIONES_BYSS,
      title: "PLANILLA DE LIQUIDACIÓN DEFINITIVA DE FINIQUITO (FALLECIDO)",
      bodyContent,
    });

    return new Promise<void>((resolve, reject) => {
      try {
        pdfMake
          .createPdf(docDefinition)
          .getBase64()
          .then((base64Data: string) => {
            const dataUri = `data:application/pdf;base64,${base64Data}`;
            const cedClean = cedulaRaw.replace(/\D/g, "") || orderId;
            const fileName = `Acta_Finiquito_${cedClean}_${nroRef}.pdf`;

            if (window.parent && window !== window.parent) {
              window.parent.postMessage(
                {
                  type: "OPEN_PDF",
                  payload: {
                    fileName,
                    data: dataUri,
                  },
                },
                "*",
              );
              resolve();
            } else {
              const isMobile = /iPhone|iPad|iPod|Android/i.test(
                navigator.userAgent,
              );
              if (isMobile) {
                pdfMake
                  .createPdf(docDefinition)
                  .getBlob()
                  .then((blob: Blob) => {
                    const url = window.URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.style.display = "none";
                    a.href = url;
                    a.download = fileName;
                    document.body.appendChild(a);
                    a.click();
                    window.URL.revokeObjectURL(url);
                    document.body.removeChild(a);
                    resolve();
                  });
              } else {
                pdfMake.createPdf(docDefinition).open();
                resolve();
              }
            }
          });
      } catch (err) {
        reject(err);
      }
    });
  }

  private formatCedula(cedula: any): string {
    if (!cedula) return "N/D";
    const clean = String(cedula).replace(/\D/g, "");
    if (!clean) return String(cedula);
    return `V-${Number(clean).toLocaleString("de-DE")}`;
  }

  private formatFecha(val: any): string {
    if (!val) return "N/A";
    const s = String(val).split("T")[0].trim();
    if (!s || s === "1900-01-01") return "N/A";
    const parts = s.split("-");
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    return String(val);
  }

  private buildActaBody(orden: any, nroRef: string): any[] {
    const formatter = new Intl.NumberFormat("de-DE", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    const fmt = (val: any) => `Bs. ${formatter.format(Number(val) || 0)}`;

    const now = new Date();
    const meses = [
      "Enero",
      "Febrero",
      "Marzo",
      "Abril",
      "Mayo",
      "Junio",
      "Julio",
      "Agosto",
      "Septiembre",
      "Octubre",
      "Noviembre",
      "Diciembre",
    ];
    const fechaEmision = `Caracas, ${now.getDate()} de ${meses[now.getMonth()]} de ${now.getFullYear()}`;

    const orderId = String(orden.id_operacion || orden.id || "S/N");
    const cedula = this.formatCedula(
      orden.cedula_beneficiario || orden.cedula_afiliado || orden.cedula,
    );
    const cedulaCausante = this.formatCedula(
      orden.cedula_afiliado || orden.cedula || orden.cedula_beneficiario,
    );
    const porcentajeCuota = `${Number(orden.porcentaje || 100)}%`;
    const nombre =
      orden.nombre ||
      `${orden.nombres_beneficiario || orden.nombres || ""} ${orden.apellidos_beneficiario || orden.apellidos || ""}`.trim() ||
      "N/D";
    const grado =
      orden.grado || orden.nombre_grado || orden.descripcion_grado || "N/D";
    const componente =
      orden.componente || orden.nombre_componente || orden.codigo_componente || "FANB";
    const motivo = orden.motivo || "CAUSA DE MUERTE / FALLECIMIENTO";
    const estatus = String(
      orden.estatus || orden.nombre_anticipo || "APROBADO",
    ).toUpperCase();
    const fechaSolicitud = orden.fecha || this.formatFecha(orden.f_creacion);
    const fechaRetiro = this.formatFecha(orden.f_retiro);

    const partida = orden.partida || "4.07.01.01.99.06";
    const proyecto = orden.proyecto || "N/A";
    const unidadEjecutora = orden.unidad_ejecutora || "N/A";
    const intereses = Number(orden.intereses) || 0;
    const deuda = Number(orden.deuda) || 0;
    const montoRecuperar = Number(orden.monto_recuperar) || 0;
    const montoNeto = Number(orden.monto ?? orden.montoBs ?? 0);

    const observacion =
      orden.observacion ||
      orden.observ_ult_modificacion ||
      "LIQUIDACIÓN DEFINITIVA DE PRESTACIONES SOCIALES CONFORME A LA LEY NEGRO PRIMERO.";

    const emisor = orden.emisor || "IPSFA";
    const revision = orden.revision || orden.usr_creacion || "N/D";
    const autoriza = orden.autoriza || orden.usr_modificacion || "N/D";
    const usrResp = this.usuario || this.getResponsable() || "SYSTEM";

    const cellLabel = (text: string) => ({
      text,
      fontSize: 8,
      bold: true,
      color: "#475569",
      fillColor: "#F8FAFC",
    });
    const cellValue = (text: string, bold = false, alignment: string = "left") => ({
      text,
      fontSize: 8.5,
      bold,
      alignment,
      color: "#0F172A",
    });

    return [
      {
        columns: [
          {
            text: `ORDEN DE PAGO N.º ${orderId}`,
            fontSize: 9.5,
            bold: true,
            color: "#334155",
          },
          {
            text: `REF.: 320.600-${nroRef}  |  ESTATUS: ${estatus}`,
            fontSize: 8.5,
            bold: true,
            alignment: "right",
            color: "#047857",
          },
        ],
        margin: [0, 0, 0, 10],
      },
      {
        text: "I. IDENTIFICACIÓN DEL BENEFICIARIO Y LIQUIDACIÓN",
        style: "seccionHeader",
        margin: [0, 4, 0, 6],
      },
      {
        table: {
          widths: ["22%", "28%", "22%", "28%"],
          body: [
            [
              cellLabel("Heredero / Beneficiario:"),
              { ...cellValue(nombre, true), colSpan: 3 },
              {},
              {},
            ],
            [
              cellLabel("C.I. Beneficiario:"),
              cellValue(cedula, true),
              cellLabel("C.I. Causante Militar:"),
              cellValue(cedulaCausante, true),
            ],
            [
              cellLabel("Grado Causante:"),
              cellValue(grado),
              cellLabel("Cuota Legal (Art. 43):"),
              cellValue(porcentajeCuota, true),
            ],
            [
              cellLabel("Componente:"),
              cellValue(componente),
              cellLabel("Fecha Solicitud:"),
              cellValue(fechaSolicitud),
            ],
            [
              cellLabel("Motivo Fallecimiento:"),
              cellValue(motivo, true),
              cellLabel("Fecha Fallecimiento:"),
              cellValue(fechaRetiro, true),
            ],
          ],
        },
        layout: {
          hLineWidth: () => 0.5,
          vLineWidth: () => 0.5,
          hLineColor: () => "#CBD5E1",
          vLineColor: () => "#CBD5E1",
        },
        margin: [0, 0, 0, 12],
      },
      {
        text: "II. IMPUTACIÓN PRESUPUESTARIA Y RESUMEN FINANCIERO",
        style: "seccionHeader",
        margin: [0, 4, 0, 6],
      },
      {
        table: {
          widths: ["25%", "25%", "25%", "25%"],
          body: [
            [
              cellLabel("Partida Presupuestaria:"),
              cellValue(partida, true),
              cellLabel("Proyecto:"),
              cellValue(proyecto),
            ],
            [
              cellLabel("Unidad Ejecutora:"),
              { ...cellValue(unidadEjecutora), colSpan: 3 },
              {},
              {},
            ],
            [
              cellLabel("Ajuste Intereses (+):"),
              cellValue(fmt(intereses), false, "right"),
              cellLabel("Deducción Deuda (-):"),
              cellValue(fmt(deuda), false, "right"),
            ],
            [
              cellLabel("Monto a Recuperar (-):"),
              cellValue(fmt(montoRecuperar), false, "right"),
              {
                text: "NETO LIQUIDADO:",
                fontSize: 9,
                bold: true,
                color: "#047857",
                fillColor: "#ECFDF5",
              },
              {
                text: fmt(montoNeto),
                fontSize: 10,
                bold: true,
                alignment: "right",
                color: "#047857",
                fillColor: "#ECFDF5",
              },
            ],
          ],
        },
        layout: {
          hLineWidth: () => 0.5,
          vLineWidth: () => 0.5,
          hLineColor: () => "#CBD5E1",
          vLineColor: () => "#CBD5E1",
        },
        margin: [0, 0, 0, 12],
      },
      {
        text: "III. BASE LEGAL Y OBSERVACIONES",
        style: "seccionHeader",
        margin: [0, 4, 0, 6],
      },
      {
        table: {
          widths: ["100%"],
          body: [
            [
              {
                stack: [
                  {
                    text: observacion,
                    fontSize: 8.5,
                    color: "#1E293B",
                    margin: [0, 0, 0, 6],
                  },
                  {
                    text: "Liquidación emitida de conformidad con el Decreto con Rango, Valor y Fuerza de Ley Orgánica de Seguridad Social de la Fuerza Armada Nacional Bolivariana (Ley Negro Primero) y su normativa vigente del I.P.S.F.A.N.B.",
                    fontSize: 7.5,
                    italics: true,
                    color: "#475569",
                  },
                ],
                margin: [4, 4, 4, 4],
              },
            ],
          ],
        },
        layout: {
          hLineWidth: () => 0.5,
          vLineWidth: () => 0.5,
          hLineColor: () => "#CBD5E1",
          vLineColor: () => "#CBD5E1",
        },
        margin: [0, 0, 0, 16],
      },
      {
        text: "IV. CONFORMIDAD Y FIRMAS",
        style: "seccionHeader",
        margin: [0, 2, 0, 8],
      },
      {
        table: {
          widths: ["33.3%", "33.3%", "33.4%"],
          body: [
            [
              {
                stack: [
                  { text: "ELABORADO / EMISOR", fontSize: 7.5, bold: true, alignment: "center", color: "#475569" },
                  { text: "\n\n_______________________", alignment: "center", fontSize: 8 },
                  { text: `${emisor} (${revision})`, fontSize: 8, alignment: "center", margin: [0, 2, 0, 0] },
                ],
                margin: [2, 6, 2, 6],
              },
              {
                stack: [
                  { text: "AUTORIZADO POR", fontSize: 7.5, bold: true, alignment: "center", color: "#475569" },
                  { text: "\n\n_______________________", alignment: "center", fontSize: 8 },
                  { text: autoriza, fontSize: 8, alignment: "center", margin: [0, 2, 0, 0] },
                ],
                margin: [2, 6, 2, 6],
              },
              {
                stack: [
                  { text: "CONFORME BENEFICIARIO", fontSize: 7.5, bold: true, alignment: "center", color: "#475569" },
                  { text: "\n\n_______________________", alignment: "center", fontSize: 8 },
                  { text: `${nombre}\n${cedula}`, fontSize: 7.5, alignment: "center", margin: [0, 2, 0, 0] },
                ],
                margin: [2, 6, 2, 6],
              },
            ],
          ],
        },
        layout: {
          hLineWidth: () => 0.5,
          vLineWidth: () => 0.5,
          hLineColor: () => "#CBD5E1",
          vLineColor: () => "#CBD5E1",
        },
        margin: [0, 0, 0, 14],
      },
      {
        columns: [
          { text: `RJBB/${usrResp}`, fontSize: 7.5, color: "#64748B" },
          {
            text: fechaEmision,
            fontSize: 8,
            alignment: "right",
            color: "#475569",
          },
        ],
      },
    ];
  }
}

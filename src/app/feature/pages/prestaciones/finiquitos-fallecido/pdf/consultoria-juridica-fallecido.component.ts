import { Component, Input, inject } from "@angular/core";
import { CommonModule } from "@angular/common";
import { PdfLayoutBase } from "../../../afiliacion/identificacion/pdf/pdf-layout-base.component";
import * as pdfMake from "pdfmake/build/pdfmake";
import { Sha256Service } from "src/app/core/services/util/sha256";
import { IHerederoFallecido } from "src/app/core/models/prestaciones/finiquito-fallecido.model";
import {
  FIRMANTES_PRESTACIONES_BYSS,
  MEMBRETE_PRESTACIONES_BYSS,
} from "../../prestaciones-pdf.constants";

export interface IConsultoriaJuridicaPayload {
  causante: {
    cedula: string;
    nombreCompleto: string;
    grado: string;
    componente: string;
    situacion: string;
    fechaIngreso: string;
    fechaFallecimiento: string;
    tiempoServicio: string;
  };
  motivo: string;
  reglaLegalEtiqueta: string;
  reglaLegalBase: string;
  numeroResuelto?: string;
  fechaResuelto?: string;
  partida: string;
  proyecto: string;
  unidadEjecutora: string;
  resumen: {
    asignacionAntiguedad: number;
    depositadoBanco: number;
    diferenciaAsignacion: number;
    montoCausaMuerte: number;
    totalDeducciones: number;
    montoNetoLiquidado: number;
  };
  herederos: IHerederoFallecido[];
  observaciones?: string;
}

@Component({
  selector: "app-consultoria-juridica-fallecido",
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="d-none">
      <!-- Logic component for Consultoría Jurídica PDF generation (Finiquito Fallecido) -->
    </div>
  `,
})
export class ConsultoriaJuridicaFallecidoComponent extends PdfLayoutBase {
  private sha256 = inject(Sha256Service);

  @Input() public usuario: string = "";

  public async generarPDFConsultoriaJuridica(
    data: IConsultoriaJuridicaPayload,
  ): Promise<void> {
    if (!data || !data.causante) return;

    const cedClean = String(data.causante.cedula || "").replace(/\D/g, "") || "SN";
    const docId = `consultoria-juridica-fcp-${cedClean}-${Date.now()}`;
    const hashId = await this.sha256.hash(docId);
    const nroRef = hashId.substring(0, 6).toUpperCase();

    const qrPayload = {
      id: hashId,
      ruta: `https://sssifanb.ipsfa.gob.ve/validar/consultoria-fcp/${nroRef}`,
      tipo: "png",
    };

    const [logoImg, qrImg, firmaImg, selloImg] = await Promise.all([
      this.loadLogo(),
      this.loadQRBase64(qrPayload),
      this.loadFirma(),
      this.loadSello(),
    ]);

    const bodyContent = this.buildBody(data, nroRef);

    const docDefinition = await this.buildDocDefinition({
      logoImg,
      photoImg: "",
      hidePhoto: true,
      pageOrientation: "portrait",
      qrImg,
      firmaImg,
      selloImg,
      headerLines: MEMBRETE_PRESTACIONES_BYSS,
      title: "REMISIÓN A CONSULTORÍA JURÍDICA — FINIQUITO POR FALLECIMIENTO",
      bodyContent,
    });

    const fileName = `Consultoria_Juridica_FCP_${cedClean}_${nroRef}.pdf`;
    return this.emitPdf(docDefinition, fileName);
  }

  private emitPdf(docDefinition: any, fileName: string): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      try {
        pdfMake
          .createPdf(docDefinition)
          .getBase64()
          .then((base64Data: string) => {
            const dataUri = `data:application/pdf;base64,${base64Data}`;
            if (window.parent && window !== window.parent) {
              window.parent.postMessage(
                { type: "OPEN_PDF", payload: { fileName, data: dataUri } },
                "*",
              );
              resolve();
              return;
            }
            const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
            if (isMobile) {
              this.descargarBlob(docDefinition, fileName).then(resolve).catch(reject);
              return;
            }
            const win = window.open("", "_blank");
            if (win) {
              pdfMake
                .createPdf(docDefinition)
                .getBlob()
                .then((blob: Blob) => {
                  const url = window.URL.createObjectURL(blob);
                  win.location.href = url;
                  resolve();
                })
                .catch(reject);
            } else {
              this.descargarBlob(docDefinition, fileName).then(resolve).catch(reject);
            }
          })
          .catch(reject);
      } catch (err) {
        reject(err);
      }
    });
  }

  private descargarBlob(docDefinition: any, fileName: string): Promise<void> {
    return pdfMake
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
      });
  }

  private formatCedula(cedula: any): string {
    if (!cedula) return "N/D";
    const clean = String(cedula).replace(/\D/g, "");
    if (!clean) return String(cedula);
    return `V-${Number(clean).toLocaleString("de-DE")}`;
  }

  private buildBody(data: IConsultoriaJuridicaPayload, nroRef: string): any[] {
    const formatter = new Intl.NumberFormat("de-DE", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    const fmt = (val: any) => `Bs. ${formatter.format(Number(val) || 0)}`;

    const now = new Date();
    const meses = [
      "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
      "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
    ];
    const fechaEmision = `Caracas, ${now.getDate()} de ${meses[now.getMonth()]} de ${now.getFullYear()}`;
    const usrResp = this.usuario || this.getResponsable() || "SYSTEM";

    const cellLabel = (text: string) => ({
      text,
      fontSize: 7.8,
      bold: true,
      color: "#475569",
      fillColor: "#F8FAFC",
    });
    const cellValue = (text: string, bold = false, alignment = "left") => ({
      text,
      fontSize: 8.2,
      bold,
      alignment,
      color: "#0F172A",
    });

    const herederosActivos = (data.herederos || []).filter((h) => h.seleccionado);
    let sumPct = 0;
    let sumBanco = 0;
    let sumDif = 0;
    let sumTotal = 0;

    const herederosRows =
      herederosActivos.length > 0
        ? herederosActivos.map((h, idx) => {
            const pct = Number(h.porcentaje) || 0;
            const banco = Number(h.montoCapitalBanco) || 0;
            const dif = Number(h.montoDiferenciaAA) || 0;
            const total = Number(h.montoAsignado) || 0;
            sumPct += pct;
            sumBanco += banco;
            sumDif += dif;
            sumTotal += total;
            const fillColor = idx % 2 === 1 ? "#F8FAFC" : "#FFFFFF";
            const origen = h.esNoAfiliado ? "No Afiliado" : "Afiliado";
            return [
              { text: String(idx + 1), alignment: "center", fontSize: 7.5, fillColor },
              { text: h.parentescoLabel || "HEREDERO", fontSize: 7.5, bold: true, fillColor },
              { text: this.formatCedula(h.cedula), fontSize: 7.5, fillColor },
              { text: `${h.nombreCompleto || "N/D"} (${origen})`, fontSize: 7.5, fillColor },
              { text: `${pct.toFixed(2)}%`, alignment: "right", fontSize: 7.5, bold: true, fillColor },
              { text: fmt(banco), alignment: "right", fontSize: 7.5, fillColor },
              { text: fmt(dif), alignment: "right", fontSize: 7.5, fillColor },
              { text: fmt(total), alignment: "right", fontSize: 7.5, bold: true, fillColor },
            ];
          })
        : [
            [
              {
                text: "Sin herederos registrados en el expediente — sujeto a Declaración de Únicos y Universales Herederos.",
                colSpan: 8,
                italics: true,
                fontSize: 8,
                alignment: "center",
                color: "#64748B",
              },
              {}, {}, {}, {}, {}, {}, {},
            ],
          ];

    const resueltoTxt = data.numeroResuelto
      ? `${data.numeroResuelto}${data.fechaResuelto ? " (" + data.fechaResuelto + ")" : ""}`
      : "No consignado";

    return [
      {
        table: {
          widths: ["16%", "84%"],
          body: [
            [{ text: "NRO. REF.:", fontSize: 9, bold: true }, { text: `320.600-${nroRef}/CJ-FCP`, fontSize: 9, bold: true }],
            [{ text: "DE:", fontSize: 9, bold: true }, { text: "GERENCIA DE BIENESTAR Y SEGURIDAD SOCIAL (BYSS)", fontSize: 9, bold: true }],
            [{ text: "PARA:", fontSize: 9, bold: true }, { text: "CONSULTORÍA JURÍDICA DEL I.P.S.F.A.N.B.", fontSize: 9, bold: true }],
            [{ text: "ASUNTO:", fontSize: 9, bold: true }, { text: "SOLICITUD DE DICTAMEN JURÍDICO Y VALIDACIÓN DE DISTRIBUCIÓN SUCESORAL (FINIQUITO FALLECIDO).", fontSize: 9, bold: true }],
            [{ text: "BASE LEGAL:", fontSize: 9, bold: true }, { text: `${data.reglaLegalBase || "Arts. 822–832 Código Civil"} · Ley Negro Primero (Arts. 43, 57, 60 y 61)`, fontSize: 8.5, bold: true }],
          ],
        },
        layout: "noBorders",
        margin: [0, 0, 0, 10],
      },
      {
        text: "I. IDENTIFICACIÓN DEL CAUSANTE MILITAR",
        style: "seccionHeader",
        margin: [0, 2, 0, 5],
      },
      {
        table: {
          widths: ["22%", "28%", "22%", "28%"],
          body: [
            [cellLabel("Causante Militar:"), { ...cellValue(data.causante.nombreCompleto || "N/D", true), colSpan: 3 }, {}, {}],
            [cellLabel("Cédula de Identidad:"), cellValue(this.formatCedula(data.causante.cedula), true), cellLabel("Situación Militar:"), cellValue(data.causante.situacion || "FCP", true)],
            [cellLabel("Grado Jerárquico:"), cellValue(data.causante.grado || "N/D"), cellLabel("Componente:"), cellValue(data.causante.componente || "FANB")],
            [cellLabel("Fecha de Ingreso:"), cellValue(data.causante.fechaIngreso || "N/D"), cellLabel("Fecha Fallec. / Retiro:"), cellValue(data.causante.fechaFallecimiento || "N/D", true)],
            [cellLabel("Tiempo de Servicio:"), cellValue(data.causante.tiempoServicio || "N/D"), cellLabel("Nro. Resuelto:"), cellValue(resueltoTxt)],
            [cellLabel("Motivo Liquidación:"), { ...cellValue(data.motivo || "FALLECIDO", true), colSpan: 3 }, {}, {}],
          ],
        },
        layout: {
          hLineWidth: () => 0.5,
          vLineWidth: () => 0.5,
          hLineColor: () => "#CBD5E1",
          vLineColor: () => "#CBD5E1",
        },
        margin: [0, 0, 0, 10],
      },
      {
        text: "II. RESUMEN ACTUARIAL E IMPUTACIÓN PRESUPUESTARIA",
        style: "seccionHeader",
        margin: [0, 2, 0, 5],
      },
      {
        table: {
          widths: ["25%", "25%", "25%", "25%"],
          body: [
            [cellLabel("Asig. Antigüedad Total:"), cellValue(fmt(data.resumen.asignacionAntiguedad), false, "right"), cellLabel("Depositado en Banco:"), cellValue(fmt(data.resumen.depositadoBanco), false, "right")],
            [cellLabel("Diferencia A.A. (Patria):"), cellValue(fmt(data.resumen.diferenciaAsignacion), true, "right"), cellLabel("Asig. Causa Muerte:"), cellValue(fmt(data.resumen.montoCausaMuerte), false, "right")],
            [cellLabel("Partida / Proyecto / UE:"), cellValue(`${data.partida || "4.07.01.01.99.06"} · ${data.proyecto || "98555"} / ${data.unidadEjecutora || "3206"}`), { text: "NETO A DISTRIBUIR:", fontSize: 8.5, bold: true, color: "#047857", fillColor: "#ECFDF5" }, { text: fmt(data.resumen.montoNetoLiquidado), fontSize: 9, bold: true, alignment: "right", color: "#047857", fillColor: "#ECFDF5" }],
          ],
        },
        layout: {
          hLineWidth: () => 0.5,
          vLineWidth: () => 0.5,
          hLineColor: () => "#CBD5E1",
          vLineColor: () => "#CBD5E1",
        },
        margin: [0, 0, 0, 10],
      },
      {
        text: `III. CUADRO DE BENEFICIARIOS HEREDEROS — ${String(data.reglaLegalEtiqueta || "CÓDIGO CIVIL").toUpperCase()}`,
        style: "seccionHeader",
        margin: [0, 2, 0, 5],
      },
      {
        table: {
          headerRows: 1,
          widths: ["4%", "12%", "13%", "24%", "8%", "13%", "13%", "13%"],
          body: [
            [
              { text: "#", style: "tableHeader", alignment: "center" },
              { text: "Parentesco", style: "tableHeader" },
              { text: "Cédula", style: "tableHeader" },
              { text: "Beneficiario Heredero", style: "tableHeader" },
              { text: "%", style: "tableHeader", alignment: "right" },
              { text: "Banco", style: "tableHeader", alignment: "right" },
              { text: "Dif. A.A.", style: "tableHeader", alignment: "right" },
              { text: "Total", style: "tableHeader", alignment: "right" },
            ],
            ...herederosRows,
            [
              { text: "TOTALES", colSpan: 4, bold: true, alignment: "right", fontSize: 8, fillColor: "#F1F5F9" },
              {}, {}, {},
              { text: `${sumPct.toFixed(2)}%`, bold: true, alignment: "right", fontSize: 8, fillColor: "#F1F5F9" },
              { text: fmt(sumBanco), bold: true, alignment: "right", fontSize: 8, fillColor: "#F1F5F9" },
              { text: fmt(sumDif), bold: true, alignment: "right", fontSize: 8, fillColor: "#F1F5F9" },
              { text: fmt(sumTotal), bold: true, alignment: "right", fontSize: 8, fillColor: "#F1F5F9" },
            ],
          ],
        },
        layout: {
          hLineWidth: () => 0.5,
          vLineWidth: () => 0.5,
          hLineColor: () => "#CBD5E1",
          vLineColor: () => "#CBD5E1",
        },
        margin: [0, 0, 0, 10],
      },
      {
        text: "IV. DICTAMEN DE CONSULTORÍA JURÍDICA Y FIRMAS",
        style: "seccionHeader",
        margin: [0, 2, 0, 5],
      },
      {
        table: {
          widths: ["100%"],
          body: [
            [
              {
                stack: [
                  {
                    text: data.observaciones || "Se remite el presente expediente para revisión jurídica de la Declaración de Únicos y Universales Herederos y validación del orden de suceder aplicado conforme al Código Civil Venezolano y la Ley Negro Primero.",
                    fontSize: 8,
                    color: "#1E293B",
                    margin: [0, 0, 0, 12],
                  },
                  {
                    text: "Observaciones / Dictamen Consultoría Jurídica: ____________________________________________________________________________\n_______________________________________________________________________________________________________________________",
                    fontSize: 7.5,
                    color: "#475569",
                  },
                ],
                margin: [4, 4, 4, 6],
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
        margin: [0, 0, 0, 10],
      },
      {
        table: {
          widths: ["33.3%", "33.3%", "33.4%"],
          body: [
            [
              {
                stack: [
                  { text: "ELABORADO POR (BYSS)", fontSize: 7.5, bold: true, alignment: "center", color: "#475569" },
                  { text: "\n\n_______________________", alignment: "center", fontSize: 8 },
                  { text: usrResp, fontSize: 7.8, alignment: "center", margin: [0, 2, 0, 0] },
                ],
                margin: [2, 4, 2, 4],
              },
              {
                stack: [
                  { text: "REVISADO POR", fontSize: 7.5, bold: true, alignment: "center", color: "#475569" },
                  { text: "\n\n_______________________", alignment: "center", fontSize: 8 },
                  { text: `${FIRMANTES_PRESTACIONES_BYSS.gerenteByssNombre}\n${FIRMANTES_PRESTACIONES_BYSS.gerenteByssCargo}`, fontSize: 7.2, alignment: "center", margin: [0, 2, 0, 0] },
                ],
                margin: [2, 4, 2, 4],
              },
              {
                stack: [
                  { text: "VISTO BUENO JURÍDICO", fontSize: 7.5, bold: true, alignment: "center", color: "#475569" },
                  { text: "\n\n_______________________", alignment: "center", fontSize: 8 },
                  { text: "CONSULTORÍA JURÍDICA I.P.S.F.A.N.B.", fontSize: 7.2, alignment: "center", margin: [0, 2, 0, 0] },
                ],
                margin: [2, 4, 2, 4],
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
        margin: [0, 0, 0, 10],
      },
      {
        columns: [
          { text: `BYSS-CJ/${usrResp}`, fontSize: 7.5, color: "#64748B" },
          { text: fechaEmision, fontSize: 8, alignment: "right", color: "#475569" },
        ],
      },
    ];
  }
}

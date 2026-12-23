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

export interface IDiferenciaAsignacionPayload {
  causante: {
    cedula: string;
    nombreCompleto: string;
    grado: string;
    componente: string;
    fechaIngreso: string;
    fechaFallecimiento: string;
  };
  partida: string;
  proyecto: string;
  unidadEjecutora: string;
  motivo: string;
  asignacionAntiguedad: number;
  depositadoBanco: number;
  diferenciaAsignacion: number;
  diasAdicionales: number;
  depositoGarantias: number;
  comisionServicios: number;
  herederos: IHerederoFallecido[];
  observaciones?: string;
}

@Component({
  selector: "app-diferencia-asignacion-fallecido",
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="d-none">
      <!-- Logic component for Diferencia de Asignación PDF generation (Finiquito Fallecido) -->
    </div>
  `,
})
export class DiferenciaAsignacionFallecidoComponent extends PdfLayoutBase {
  private sha256 = inject(Sha256Service);

  @Input() public usuario: string = "";

  public async generarPDFDiferenciaAsignacion(
    data: IDiferenciaAsignacionPayload,
  ): Promise<void> {
    if (!data || !data.causante) return;

    const cedClean = String(data.causante.cedula || "").replace(/\D/g, "") || "SN";
    const docId = `diferencia-aa-fcp-${cedClean}-${Date.now()}`;
    const hashId = await this.sha256.hash(docId);
    const nroRef = hashId.substring(0, 6).toUpperCase();

    const qrPayload = {
      id: hashId,
      ruta: `https://sssifanb.ipsfa.gob.ve/validar/diferencia-aa-fcp/${nroRef}`,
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
      title: "LIQUIDACIÓN DE DIFERENCIA DE ASIGNACIÓN DE ANTIGÜEDAD (FALLECIDO)",
      bodyContent,
    });

    const fileName = `Diferencia_Asignacion_FCP_${cedClean}_${nroRef}.pdf`;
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

  private buildBody(data: IDiferenciaAsignacionPayload, nroRef: string): any[] {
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

    const herederosActivos = (data.herederos || []).filter(
      (h) => h.seleccionado && Number(h.porcentaje) > 0,
    );
    let totalPct = 0;
    let totalDif = 0;

    const rows =
      herederosActivos.length > 0
        ? herederosActivos.map((h, idx) => {
            const pct = Number(h.porcentaje) || 0;
            const dif =
              h.montoDiferenciaAA !== undefined
                ? Number(h.montoDiferenciaAA)
                : Number(((data.diferenciaAsignacion * pct) / 100).toFixed(2));
            totalPct += pct;
            totalDif += dif;
            const fillColor = idx % 2 === 1 ? "#F8FAFC" : "#FFFFFF";
            const cta = String(h.cuentaBancaria || "").trim() || "PENDIENTE 0102";
            const esPatriaOk = /^0102\d{16}$/.test(cta.replace(/\D/g, ""));
            return [
              { text: String(idx + 1), alignment: "center", fontSize: 7.5, fillColor },
              { text: h.parentescoLabel || "HEREDERO", fontSize: 7.5, bold: true, fillColor },
              { text: this.formatCedula(h.cedula), fontSize: 7.5, fillColor },
              { text: h.nombreCompleto || "N/D", fontSize: 7.5, fillColor },
              {
                text: cta,
                fontSize: 7.2,
                color: esPatriaOk ? "#065F46" : "#B45309",
                bold: esPatriaOk,
                alignment: "center",
                fillColor,
              },
              { text: `${pct.toFixed(2)}%`, alignment: "right", fontSize: 7.5, bold: true, fillColor },
              { text: fmt(dif), alignment: "right", fontSize: 7.8, bold: true, fillColor },
            ];
          })
        : [
            [
              {
                text: "No hay herederos con cuota asignada para Diferencia de Asignación.",
                colSpan: 7,
                alignment: "center",
                italics: true,
                fontSize: 8,
                color: "#64748B",
              },
              {}, {}, {}, {}, {}, {},
            ],
          ];

    return [
      {
        columns: [
          { text: `REF.: 320.600-${nroRef}/DIF-AA`, fontSize: 9, bold: true, color: "#334155" },
          { text: "PAGO VÍA NÓMINA PATRIA (TIPO MOV. 14)", fontSize: 8.5, bold: true, alignment: "right", color: "#047857" },
        ],
        margin: [0, 0, 0, 10],
      },
      {
        text: "I. IDENTIFICACIÓN DEL CAUSANTE E IMPUTACIÓN PRESUPUESTARIA",
        style: "seccionHeader",
        margin: [0, 2, 0, 5],
      },
      {
        table: {
          widths: ["22%", "28%", "22%", "28%"],
          body: [
            [cellLabel("Causante Militar:"), { ...cellValue(data.causante.nombreCompleto || "N/D", true), colSpan: 3 }, {}, {}],
            [cellLabel("Cédula Causante:"), cellValue(this.formatCedula(data.causante.cedula), true), cellLabel("Componente:"), cellValue(data.causante.componente || "FANB")],
            [cellLabel("Grado:"), cellValue(data.causante.grado || "N/D"), cellLabel("Fecha Ingreso:"), cellValue(data.causante.fechaIngreso || "N/D")],
            [cellLabel("Fecha Fallec. / Retiro:"), cellValue(data.causante.fechaFallecimiento || "N/D", true), cellLabel("Motivo:"), cellValue(data.motivo || "FALLECIDO")],
            [cellLabel("Partida Presupuestaria:"), cellValue(data.partida || "4.07.01.01.99.06", true), cellLabel("Proyecto / U.E.:"), cellValue(`${data.proyecto || "98555"} / ${data.unidadEjecutora || "3206"}`)],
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
        text: "II. DETERMINACIÓN DE LA DIFERENCIA DE ASIGNACIÓN NO COLOCADA EN BANCO",
        style: "seccionHeader",
        margin: [0, 2, 0, 5],
      },
      {
        table: {
          widths: ["28%", "22%", "28%", "22%"],
          body: [
            [cellLabel("Asignación de Antigüedad (PACE):"), cellValue(fmt(data.asignacionAntiguedad), true, "right"), cellLabel("Menos Depositado en Banco:"), cellValue(fmt(data.depositadoBanco), false, "right")],
            [cellLabel("Días Adicionales:"), cellValue(fmt(data.diasAdicionales), false, "right"), cellLabel("Depósito de Garantías:"), cellValue(fmt(data.depositoGarantias), false, "right")],
            [cellLabel("Comisión de Servicios:"), cellValue(fmt(data.comisionServicios), false, "right"), { text: "DIFERENCIA A.A. (PATRIA):", fontSize: 8.5, bold: true, color: "#047857", fillColor: "#ECFDF5" }, { text: fmt(data.diferenciaAsignacion), fontSize: 9.5, bold: true, alignment: "right", color: "#047857", fillColor: "#ECFDF5" }],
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
        text: "III. DISTRIBUCIÓN DE DIFERENCIA DE ASIGNACIÓN POR HEREDERO (NÓMINA PATRIA · BANCO DE VENEZUELA 0102)",
        style: "seccionHeader",
        margin: [0, 2, 0, 5],
      },
      {
        table: {
          headerRows: 1,
          widths: ["4%", "12%", "13%", "24%", "23%", "9%", "15%"],
          body: [
            [
              { text: "#", style: "tableHeader", alignment: "center" },
              { text: "Parentesco", style: "tableHeader" },
              { text: "Cédula", style: "tableHeader" },
              { text: "Beneficiario Heredero", style: "tableHeader" },
              { text: "Cuenta Patria (0102)", style: "tableHeader", alignment: "center" },
              { text: "%", style: "tableHeader", alignment: "right" },
              { text: "Dif. A.A. (Bs.)", style: "tableHeader", alignment: "right" },
            ],
            ...rows,
            [
              { text: "TOTAL DIFERENCIA A.A. A REMITIR EN NÓMINA PATRIA", colSpan: 5, bold: true, alignment: "right", fontSize: 8, fillColor: "#F1F5F9" },
              {}, {}, {}, {},
              { text: `${totalPct.toFixed(2)}%`, bold: true, alignment: "right", fontSize: 8, fillColor: "#F1F5F9" },
              { text: fmt(totalDif), bold: true, alignment: "right", fontSize: 8.5, fillColor: "#F1F5F9" },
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
        text: data.observaciones || "Nota: Los montos correspondientes a la Diferencia de Asignación de Antigüedad no colocada en banco se generan como asientos tipo_movimiento = 14 (estatus 280) vinculados a cada familiar heredero para su inclusión en Nómina Patria (ONTNOM 80 columnas).",
        fontSize: 7.8,
        italics: true,
        color: "#475569",
        margin: [0, 0, 0, 14],
      },
      {
        table: {
          widths: ["33.3%", "33.3%", "33.4%"],
          body: [
            [
              {
                stack: [
                  { text: "ELABORADO POR", fontSize: 7.5, bold: true, alignment: "center", color: "#475569" },
                  { text: "\n\n_______________________", alignment: "center", fontSize: 8 },
                  { text: usrResp, fontSize: 7.8, alignment: "center", margin: [0, 2, 0, 0] },
                ],
                margin: [2, 4, 2, 4],
              },
              {
                stack: [
                  { text: "VERIFICADO POR", fontSize: 7.5, bold: true, alignment: "center", color: "#475569" },
                  { text: "\n\n_______________________", alignment: "center", fontSize: 8 },
                  { text: "SUB. GERENCIA DE PRESTACIONES", fontSize: 7.2, alignment: "center", margin: [0, 2, 0, 0] },
                ],
                margin: [2, 4, 2, 4],
              },
              {
                stack: [
                  { text: "APROBADO POR", fontSize: 7.5, bold: true, alignment: "center", color: "#475569" },
                  { text: "\n\n_______________________", alignment: "center", fontSize: 8 },
                  { text: `${FIRMANTES_PRESTACIONES_BYSS.gerenteByssNombre}\n${FIRMANTES_PRESTACIONES_BYSS.gerenteByssCargo}`, fontSize: 7.2, alignment: "center", margin: [0, 2, 0, 0] },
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
          { text: `BYSS-DIF/${usrResp}`, fontSize: 7.5, color: "#64748B" },
          { text: fechaEmision, fontSize: 8, alignment: "right", color: "#475569" },
        ],
      },
    ];
  }
}

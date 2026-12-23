import { Component, Input, inject } from "@angular/core";
import { CommonModule } from "@angular/common";
import { PdfLayoutBase } from "../../../afiliacion/identificacion/pdf/pdf-layout-base.component";
import * as pdfMake from "pdfmake/build/pdfmake";
import { Sha256Service } from "src/app/core/services/util/sha256";
import {
  FIRMANTES_PRESTACIONES_BYSS,
  MEMBRETE_PRESTACIONES_BYSS,
} from "../../prestaciones-pdf.constants";

@Component({
  selector: "app-carta-banco-finiquito-fallecido",
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="d-none">
      <!-- Logic component for Carta a Banco Memorandum PDF generation (Finiquitos) -->
    </div>
  `,
})
export class CartaBancoFiniquitoFallecidoComponent extends PdfLayoutBase {
  private sha256 = inject(Sha256Service);

  @Input() public finiquitosList: any[] = [];
  @Input() public fechaDesde: string = "";
  @Input() public fechaHasta: string = "";
  @Input() public usuario: string = "";

  public numeroALetras(num: number): string {
    const unidades = [
      "",
      "UN",
      "DOS",
      "TRES",
      "CUATRO",
      "CINCO",
      "SEIS",
      "SIETE",
      "OCHO",
      "NUEVE",
      "DIEZ",
      "ONCE",
      "DOCE",
      "TRECE",
      "CATORCE",
      "QUINCE",
      "DIECISEIS",
      "DIECISIETE",
      "DIECIOCHO",
      "DIECINUEVE",
      "VEINTE",
      "VEINTIUNO",
      "VEINTIDOS",
      "VEINTITRES",
      "VEINTICUATRO",
      "VEINTICINCO",
      "VEINTISEIS",
      "VEINTISIETE",
      "VEINTIOCHO",
      "VEINTINUEVE",
    ];
    const decenas = [
      "",
      "",
      "VEINTE",
      "TREINTA",
      "CUARENTA",
      "CINCUENTA",
      "SESENTA",
      "SETENTA",
      "OCHENTA",
      "NOVENTA",
    ];
    const centenas = [
      "",
      "CIENTO",
      "DOSCIENTOS",
      "TRESCIENTOS",
      "CUATROCIENTOS",
      "QUINIENTOS",
      "SEISCIENTOS",
      "SETECIENTOS",
      "OCHOCIENTOS",
      "NOVECIENTOS",
    ];

    if (num === 0) return "CERO";
    if (num === 1) return "UNA";
    if (num < 30) return unidades[num];
    if (num < 100) {
      const d = Math.floor(num / 10);
      const u = num % 10;
      return u === 0 ? decenas[d] : `${decenas[d]} Y ${unidades[u]}`;
    }
    if (num === 100) return "CIEN";
    if (num < 1000) {
      const c = Math.floor(num / 100);
      const r = num % 100;
      return `${centenas[c]} ${this.numeroALetras(r)}`.trim();
    }
    if (num < 1000000) {
      const miles = Math.floor(num / 1000);
      const r = num % 1000;
      const strMiles = miles === 1 ? "MIL" : `${this.numeroALetras(miles)} MIL`;
      return r === 0 ? strMiles : `${strMiles} ${this.numeroALetras(r)}`.trim();
    }
    return String(num);
  }

  public async generarPDFCartaBancoFiniquitos(
    listaCustom?: any[],
  ): Promise<void> {
    const list = listaCustom || this.finiquitosList || [];
    if (list.length === 0) return;

    const docId = `cartabanco-finiquitos-${Date.now()}`;
    const hashId = await this.sha256.hash(docId);
    const nroRef = hashId.substring(0, 6).toUpperCase();

    const qrPayload = {
      id: hashId,
      ruta: `https://sssifanb.ipsfa.gob.ve/validar/cartabanco-finiquito/${nroRef}`,
      tipo: "png",
    };

    const [logoImg, qrImg, firmaImg, selloImg] = await Promise.all([
      this.loadLogo(),
      this.loadQRBase64(qrPayload),
      this.loadFirma(),
      this.loadSello(),
    ]);

    const bodyContent = this.buildCartaBancoBody(list, nroRef);

    const docDefinition = await this.buildDocDefinition({
      logoImg,
      photoImg: "",
      hidePhoto: true,
      pageOrientation: "portrait",
      qrImg,
      firmaImg,
      selloImg,
      headerLines: MEMBRETE_PRESTACIONES_BYSS,
      title: "MEMORÁNDUM - REMISIÓN DE FINIQUITOS POR FALLECIMIENTO",
      bodyContent,
    });

    return new Promise<void>((resolve, reject) => {
      try {
        pdfMake
          .createPdf(docDefinition)
          .getBase64()
          .then((base64Data: string) => {
            const dataUri = `data:application/pdf;base64,${base64Data}`;
            const fileName = `Carta_A_Banco_Finiquitos_${nroRef}.pdf`;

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
                  })
                  .catch(reject);
              } else {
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
                    })
                    .catch(reject);
                }
              }
            }
          })
          .catch(reject);
      } catch (err) {
        reject(err);
      }
    });
  }

  private formatCedula(cedula: any): string {
    if (!cedula) return "";
    const str = String(cedula).trim();
    const cleanNum = str.replace(/\D/g, "");
    if (cleanNum) {
      return Number(cleanNum).toLocaleString("de-DE");
    }
    return str;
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

  private extraerMetaHeredero(item: any): {
    parentesco: string;
    porcentaje: number;
    montoBanco: number;
  } {
    const obs = String(item?.observacion || item?.observaciones || "");
    const parMatch = obs.match(/\[HEREDERO\s+([^-\]|]+?)\s*-\s*([0-9]+(?:\.[0-9]+)?)%/i);
    const bancoMatch = obs.match(/BANCO:\s*([0-9]+(?:\.[0-9]+)?)/i);
    const montoTotal = Number(item?.monto) || Number(item?.montoBs) || 0;
    const porcentaje =
      parMatch && !isNaN(parseFloat(parMatch[2]))
        ? parseFloat(parMatch[2])
        : Number(item?.porcentaje) || 100;
    const montoBanco =
      bancoMatch && !isNaN(parseFloat(bancoMatch[1]))
        ? parseFloat(bancoMatch[1])
        : montoTotal;
    return {
      parentesco: parMatch ? parMatch[1].trim() : "HEREDERO",
      porcentaje,
      montoBanco,
    };
  }

  private buildCartaBancoBody(list: any[], hashRef: string): any[] {
    const formatter = new Intl.NumberFormat("de-DE", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    const fmt = (val: any) => formatter.format(Number(val) || 0);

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
    const fechaActualTexto = `Caracas, ${now.getDate()} de ${meses[now.getMonth()]} de ${now.getFullYear()}`;

    let fechaProcesados = `${String(now.getDate()).padStart(2, "0")}/${String(now.getMonth() + 1).padStart(2, "0")}/${now.getFullYear()}`;
    if (this.fechaDesde) {
      const fParts = this.fechaDesde.split(" ")[0].split("-");
      if (fParts.length === 3) {
        fechaProcesados = `${fParts[2]}/${fParts[1]}/${fParts[0]}`;
      }
    }

    const sortedList = [...list].sort((a, b) => {
      const causA = Number(String(a.cedula_afiliado || a.cedula || 0).replace(/\D/g, ""));
      const causB = Number(String(b.cedula_afiliado || b.cedula || 0).replace(/\D/g, ""));
      if (causA !== causB) return causA - causB;
      const cedA = Number(String(a.cedula_beneficiario || a.cedula || 0).replace(/\D/g, ""));
      const cedB = Number(String(b.cedula_beneficiario || b.cedula || 0).replace(/\D/g, ""));
      return cedA - cedB;
    });

    const cantidadNumeros = sortedList.length;
    const cantidadLetras = this.numeroALetras(cantidadNumeros);
    const usrModificacion = this.usuario || this.getResponsable() || "SYSTEM";

    let totalMonto = 0;
    const tableRows = sortedList.map((item, idx) => {
      const cedCausante = this.formatCedula(
        item.cedula_afiliado || item.cedula || item.cedula_beneficiario || "",
      );
      const cedHeredero = this.formatCedula(
        item.cedula_beneficiario || item.cedula || item.cedula_afiliado || "",
      );
      const nombre =
        item.nombre ||
        `${item.nombres_beneficiario || ""} ${item.apellidos_beneficiario || ""}`.trim() ||
        "N/A";
      const grado =
        item.grado || item.nombre_grado || item.descripcion_grado || "N/D";
      const componente =
        item.componenteCodigo ||
        item.codigo_componente ||
        item.componente ||
        "FANB";
      const partida = item.partida || "4.07.01.01.99.06";
      const fFallec = this.formatFecha(item.f_retiro);
      const meta = this.extraerMetaHeredero(item);
      totalMonto += meta.montoBanco;

      const rowBg = idx % 2 === 1 ? "#F8FAFC" : "#FFFFFF";

      return [
        { text: (idx + 1).toString(), alignment: "center", fontSize: 7, fillColor: rowBg },
        { text: cedCausante, fontSize: 7, bold: true, fillColor: rowBg },
        { text: `${nombre}\nC.I. ${cedHeredero}`, fontSize: 7, fillColor: rowBg },
        { text: meta.parentesco, fontSize: 7, alignment: "center", fillColor: rowBg },
        { text: `${meta.porcentaje.toFixed(2)}%`, fontSize: 7, bold: true, alignment: "right", fillColor: rowBg },
        { text: `${componente}\n${grado}`, fontSize: 6.8, alignment: "center", fillColor: rowBg },
        { text: partida, fontSize: 6.5, alignment: "center", fillColor: rowBg },
        { text: fFallec, fontSize: 6.8, alignment: "center", fillColor: rowBg },
        { text: fmt(meta.montoBanco), alignment: "right", fontSize: 7.2, bold: true, fillColor: rowBg },
      ];
    });

    return [
      {
        text: "MEMORÁNDUM",
        alignment: "center",
        fontSize: 14,
        bold: true,
        margin: [0, 0, 0, 15],
      },
      {
        table: {
          widths: ["15%", "85%"],
          body: [
            [
              { text: "Nro.", fontSize: 10, bold: true },
              { text: `320.600-${hashRef}/FIN-FCP`, fontSize: 10, bold: true },
            ],
            [
              { text: "DE:", fontSize: 10, bold: true },
              {
                text: "TCNEL. GERENTE DE BIENESTAR Y SEGURIDAD SOCIAL",
                fontSize: 10,
                bold: true,
              },
            ],
            [
              { text: "PARA:", fontSize: 10, bold: true },
              {
                text: "CNEL. GERENTE DE FINANZAS\nA/C SUB. GERENCIA DE TESORERIA",
                fontSize: 10,
                bold: true,
              },
            ],
            [
              { text: "ASUNTO:", fontSize: 10, bold: true },
              {
                text: "REMISIÓN DE LIQUIDACIONES DEFINITIVAS POR FALLECIMIENTO (DISTRIBUCIÓN DE CAPITAL EN BANCO POR PORCENTAJE A HEREDEROS).",
                fontSize: 10,
                bold: true,
              },
            ],
            [
              { text: "REF.:", fontSize: 10, bold: true },
              {
                text: "CÓDIGO CIVIL VENEZOLANO (ARTS. 822–832) Y LOSSFANB (LEY NEGRO PRIMERO)",
                fontSize: 10,
                bold: true,
              },
            ],
          ],
        },
        layout: "noBorders",
        margin: [0, 0, 0, 20],
      },
      {
        text: [
          "    Tengo el honor de dirigirme a usted en la oportunidad de remitirle anexo a la presente ",
          { text: `${cantidadLetras} ( ${cantidadNumeros} )`, bold: true },
          " cuotas de liquidaciones definitivas de finiquito de prestaciones sociales por causa de fallecimiento, distribuidas por porcentaje entre los beneficiarios herederos conforme al orden de suceder vigente, debidamente aprobadas para su trámite bancario y pago, procesadas al ",
          { text: fechaProcesados, bold: true },
          ".\n\n",
          "    Remisión que hago llegar a usted, para su conocimiento y demás fines.\n\n\n",
        ],
        fontSize: 10,
        alignment: "justify",
        lineHeight: 1.5,
        margin: [0, 0, 0, 15],
      },
      {
        stack: [
          { text: "Atentamente,", alignment: "center", fontSize: 10 },
          {
            text: fechaActualTexto,
            alignment: "right",
            fontSize: 9,
            margin: [0, 5, 0, 20],
          },
          {
            text: `${FIRMANTES_PRESTACIONES_BYSS.gerenteByssNombre}\n${FIRMANTES_PRESTACIONES_BYSS.gerenteByssCargo}`,
            alignment: "center",
            bold: true,
            fontSize: 9.5,
          },
        ],
        margin: [0, 0, 0, 20],
      },
      {
        text: "RELACIÓN DE FINIQUITOS POR FALLECIMIENTO — DISTRIBUCIÓN DE CAPITAL EN BANCO POR HEREDERO",
        style: "seccionHeader",
        alignment: "center",
        margin: [0, 10, 0, 8],
        pageBreak: "before",
      },
      {
        table: {
          headerRows: 1,
          widths: ["4%", "11%", "23%", "10%", "7%", "10%", "12%", "9%", "14%"],
          body: [
            [
              { text: "#", style: "tableHeader", alignment: "center" },
              { text: "C.I. Causante", style: "tableHeader" },
              { text: "Beneficiario Heredero", style: "tableHeader" },
              { text: "Parentesco", style: "tableHeader", alignment: "center" },
              { text: "%", style: "tableHeader", alignment: "right" },
              { text: "Comp./Grado", style: "tableHeader", alignment: "center" },
              { text: "Partida", style: "tableHeader", alignment: "center" },
              { text: "F. Fallec.", style: "tableHeader", alignment: "center" },
              { text: "Banco (Bs.)", style: "tableHeader", alignment: "right" },
            ],
            ...tableRows,
            [
              {
                text: "TOTAL CAPITAL EN BANCO REMITIDO",
                colSpan: 8,
                bold: true,
                alignment: "right",
                fontSize: 8.2,
                fillColor: "#F1F5F9",
              },
              {},
              {},
              {},
              {},
              {},
              {},
              {},
              {
                text: fmt(totalMonto),
                bold: true,
                alignment: "right",
                fontSize: 8.2,
                fillColor: "#F1F5F9",
              },
            ],
          ],
        },
        layout: {
          hLineWidth: () => 0.5,
          vLineWidth: () => 0.5,
          hLineColor: () => "#cbd5e1",
          vLineColor: () => "#cbd5e1",
        },
      },
      {
        text: `RJBB/${usrModificacion}`,
        fontSize: 8,
        margin: [0, 20, 0, 0],
      },
    ];
  }
}

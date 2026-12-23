import { Component, Input, inject } from "@angular/core";
import { CommonModule } from "@angular/common";
import { PdfLayoutBase } from "../../../afiliacion/identificacion/pdf/pdf-layout-base.component";
import * as pdfMake from "pdfmake/build/pdfmake";
import { Sha256Service } from "src/app/core/services/util/sha256";
import { MEMBRETE_PRESTACIONES_BYSS } from "../../prestaciones-pdf.constants";

export interface IReporteMedidasMeta {
  estatusNombre: string;
  filtroTipo: string;
  fechaDesde: string;
  fechaHasta: string;
}

@Component({
  selector: "app-medida-judicial-pdf",
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="d-none">
      <!-- Generador PDF para Medida Judicial Individual y Reporte Consolidado -->
    </div>
  `,
})
export class MedidaJudicialPdfComponent extends PdfLayoutBase {
  private sha256 = inject(Sha256Service);

  @Input() public usuario: string = "";

  /**
   * Genera la Planilla / Constancia PDF individual de una Medida Judicial
   */
  public async generarPDFMedidaIndividual(medida: any): Promise<void> {
    if (!medida) return;

    const cedulaRaw = String(medida.cedula || "").trim();
    const oficio = String(medida.oficio || medida.nro_oficio || "SN").trim();
    const docId = `medida-judicial-${cedulaRaw}-${oficio}-${Date.now()}`;
    const hashId = await this.sha256.hash(docId);
    const nroRef = hashId.substring(0, 6).toUpperCase();

    const qrPayload = {
      id: hashId,
      ruta: `https://sssifanb.ipsfa.gob.ve/validar/medida-judicial/${nroRef}`,
      tipo: "png",
    };

    const [logoImg, qrImg, firmaImg, selloImg] = await Promise.all([
      this.loadLogo(),
      this.loadQRBase64(qrPayload),
      this.loadFirma(),
      this.loadSello(),
    ]);

    const bodyContent = this.buildMedidaIndividualBody(medida, nroRef);

    const docDefinition = await this.buildDocDefinition({
      logoImg,
      photoImg: "",
      hidePhoto: true,
      pageOrientation: "portrait",
      qrImg,
      firmaImg,
      selloImg,
      headerLines: MEMBRETE_PRESTACIONES_BYSS,
      title: "PLANILLA DE MEDIDA JUDICIAL",
      bodyContent,
    });

    const cedClean = cedulaRaw.replace(/\D/g, "") || "SN";
    const fileName = `Medida_Judicial_${cedClean}_${nroRef}.pdf`;
    await this.dispatchPdf(docDefinition, fileName);
  }

  /**
   * Genera el Reporte Consolidado PDF (orientación horizontal) del listado actual de Medidas Judiciales
   */
  public async generarPDFReporteMedidas(
    medidas: any[],
    meta: IReporteMedidasMeta,
  ): Promise<void> {
    if (!Array.isArray(medidas) || medidas.length === 0) return;

    const docId = `reporte-medidas-${meta.estatusNombre}-${Date.now()}`;
    const hashId = await this.sha256.hash(docId);
    const nroRef = hashId.substring(0, 6).toUpperCase();

    const qrPayload = {
      id: hashId,
      ruta: `https://sssifanb.ipsfa.gob.ve/validar/reporte-judiciales/${nroRef}`,
      tipo: "png",
    };

    const [logoImg, qrImg, firmaImg, selloImg] = await Promise.all([
      this.loadLogo(),
      this.loadQRBase64(qrPayload),
      this.loadFirma(),
      this.loadSello(),
    ]);

    const bodyContent = this.buildReporteConsolidadoBody(medidas, meta, nroRef);

    const docDefinition = await this.buildDocDefinition({
      logoImg,
      photoImg: "",
      hidePhoto: true,
      pageOrientation: "landscape",
      qrImg,
      firmaImg,
      selloImg,
      headerLines: MEMBRETE_PRESTACIONES_BYSS,
      title: "REPORTE CONSOLIDADO DE MEDIDAS JUDICIALES",
      bodyContent,
    });

    const cleanTab = String(meta.estatusNombre || "MEDIDAS")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "_");
    const today = new Date().toISOString().substring(0, 10);
    const fileName = `Reporte_Medidas_Judiciales_${cleanTab}_${today}.pdf`;
    await this.dispatchPdf(docDefinition, fileName);
  }

  private dispatchPdf(docDefinition: any, fileName: string): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      try {
        pdfMake
          .createPdf(docDefinition)
          .getBase64()
          .then((base64Data: string) => {
            const dataUri = `data:application/pdf;base64,${base64Data}`;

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
                pdfMake.createPdf(docDefinition).open();
                resolve();
              }
            }
          })
          .catch(reject);
      } catch (err) {
        reject(err);
      }
    });
  }

  private buildMedidaIndividualBody(medida: any, nroRef: string): any[] {
    const formatter = new Intl.NumberFormat("de-DE", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    const fmt = (val: any) => `Bs. ${formatter.format(Number(val) || 0)}`;
    const fechaEmision = this.getFechaEmisionLarga();

    const titular =
      medida.titularNombre ||
      `${medida.nombres || ""} ${medida.apellidos || ""}`.trim() ||
      medida.nombre_militar ||
      "N/D";
    const cedulaTitular = this.formatCedula(medida.cedula);
    const grado = medida.grado || medida.grado_nombre || "N/D";

    const beneficiario = String(
      medida.nombre || medida.n_beneficiario || "N/D",
    ).toUpperCase();
    const ciBeneficiario = this.formatCedula(
      medida.ci_beneficiario || medida.cedula_beneficiario,
    );
    const parentesco = this.getParentescoLabel(medida.parentesco_id);
    const autorizado = String(medida.n_autorizado || "NO REGISTRADO").toUpperCase();
    const ciAutorizado = medida.ci_autorizado
      ? this.formatCedula(medida.ci_autorizado)
      : "N/A";

    const tipoMedida = String(
      medida.tipo ||
        medida.tipoNombre ||
        (medida.tipo_medida_id == 2
          ? "INTERESES"
          : "ASIGNACIÓN DE ANTIGÜEDAD"),
    ).toUpperCase();
    const oficio = String(medida.oficio || medida.nro_oficio || "S/N").toUpperCase();
    const expediente = String(
      medida.expediente || medida.nro_expediente || "S/N",
    ).toUpperCase();
    const fechaDoc =
      medida.fechaDoc || this.formatFecha(medida.f_documento);
    const estatus = this.getEstatusLabel(medida.status_id);
    const formaPago = this.getFormaPagoLabel(medida.forma_pago_id);

    const porcentaje = Number(medida.porcentaje || 0);
    const ut = Number(medida.unidad_tributaria || 0);
    const mensualidades = Number(medida.mensualidades || 0);
    const cantSalario = Number(medida.cantidad_salario || 0);
    const totalMonto = Number(medida.total_monto || 0);

    let modalidadTexto = "MONTO FIJO";
    if (porcentaje > 0) {
      modalidadTexto = `PORCENTAJE (${porcentaje}%)`;
    } else if (mensualidades > 0 || cantSalario > 0) {
      modalidadTexto = `SALARIOS × MESES (${mensualidades} mes(es) · Bs. ${formatter.format(cantSalario)})`;
    } else if (ut > 0) {
      modalidadTexto = `UNIDADES TRIBUTARIAS (${ut} U.T.)`;
    }

    const institucion = String(
      medida.institucion || medida.desc_institucion || "N/D",
    ).toUpperCase();
    const cargoAutoridad = String(
      medida.cargo_autoridad || "N/D",
    ).toUpperCase();
    const observacion = String(
      medida.desc_embargo ||
        medida.observacion ||
        "SIN OBSERVACIONES REGISTRADAS.",
    );

    const usrCreacion = String(medida.usr_creacion || "N/D");
    const fCreacion = this.formatFecha(medida.f_creacion);
    const usrResp = this.usuario || this.getResponsable() || "SYSTEM";

    const cellLabel = (text: string) => ({
      text,
      fontSize: 8,
      bold: true,
      color: "#475569",
      fillColor: "#F8FAFC",
    });
    const cellValue = (
      text: string,
      bold = false,
      alignment: string = "left",
    ) => ({
      text,
      fontSize: 8.5,
      bold,
      alignment,
      color: "#0F172A",
    });

    const tableLayout = {
      hLineWidth: () => 0.5,
      vLineWidth: () => 0.5,
      hLineColor: () => "#CBD5E1",
      vLineColor: () => "#CBD5E1",
    };

    return [
      {
        columns: [
          {
            text: `EXPEDIENTE N.º ${expediente}  |  OFICIO N.º ${oficio}`,
            fontSize: 9,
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
        text: "I. IDENTIFICACIÓN DEL TITULAR MILITAR Y MANDATO",
        style: "seccionHeader",
        margin: [0, 4, 0, 6],
      },
      {
        table: {
          widths: ["22%", "28%", "22%", "28%"],
          body: [
            [
              cellLabel("Titular Militar:"),
              { ...cellValue(titular, true), colSpan: 3 },
              {},
              {},
            ],
            [
              cellLabel("Cédula Titular:"),
              cellValue(cedulaTitular, true),
              cellLabel("Grado:"),
              cellValue(grado),
            ],
            [
              cellLabel("Tipo de Medida:"),
              cellValue(tipoMedida, true),
              cellLabel("Fecha Documento:"),
              cellValue(fechaDoc, true),
            ],
            [
              cellLabel("N° de Oficio:"),
              cellValue(oficio),
              cellLabel("N° de Expediente:"),
              cellValue(expediente),
            ],
          ],
        },
        layout: tableLayout,
        margin: [0, 0, 0, 11],
      },
      {
        text: "II. BENEFICIARIO JUDICIAL Y AUTORIZADO",
        style: "seccionHeader",
        margin: [0, 2, 0, 6],
      },
      {
        table: {
          widths: ["22%", "28%", "22%", "28%"],
          body: [
            [
              cellLabel("Beneficiario:"),
              { ...cellValue(beneficiario, true), colSpan: 3 },
              {},
              {},
            ],
            [
              cellLabel("C.I. Beneficiario:"),
              cellValue(ciBeneficiario, true),
              cellLabel("Parentesco:"),
              cellValue(parentesco),
            ],
            [
              cellLabel("Autorizado a Cobrar:"),
              cellValue(autorizado),
              cellLabel("C.I. Autorizado:"),
              cellValue(ciAutorizado),
            ],
          ],
        },
        layout: tableLayout,
        margin: [0, 0, 0, 11],
      },
      {
        text: "III. DETERMINACIÓN FINANCIERA Y ÓRGANO JURISDICCIONAL",
        style: "seccionHeader",
        margin: [0, 2, 0, 6],
      },
      {
        table: {
          widths: ["22%", "28%", "22%", "28%"],
          body: [
            [
              cellLabel("Modalidad Cálculo:"),
              cellValue(modalidadTexto, true),
              cellLabel("Forma de Pago:"),
              cellValue(formaPago, true),
            ],
            [
              cellLabel("Juzgado / Institución:"),
              cellValue(institucion),
              cellLabel("Cargo Autoridad:"),
              cellValue(cargoAutoridad),
            ],
            [
              cellLabel("Registrado por:"),
              cellValue(`${usrCreacion} (${fCreacion})`),
              {
                text: "MONTO A RETENER:",
                fontSize: 8.5,
                bold: true,
                color: "#047857",
                fillColor: "#ECFDF5",
              },
              {
                text: fmt(totalMonto),
                fontSize: 10,
                bold: true,
                alignment: "right",
                color: "#047857",
                fillColor: "#ECFDF5",
              },
            ],
          ],
        },
        layout: tableLayout,
        margin: [0, 0, 0, 11],
      },
      {
        text: "IV. DESCRIPCIÓN DEL EMBARGO Y BASE LEGAL",
        style: "seccionHeader",
        margin: [0, 2, 0, 6],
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
                    text: "Constancia emitida conforme a los Art. 7 y Art. 57 del Decreto con Rango, Valor y Fuerza de Ley Orgánica de Seguridad Social de la Fuerza Armada Nacional Bolivariana (Ley Negro Primero).",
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
        layout: tableLayout,
        margin: [0, 0, 0, 16],
      },
      {
        columns: [
          { text: `IPSFA / ${usrResp}`, fontSize: 7.5, color: "#64748B" },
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

  private buildReporteConsolidadoBody(
    medidas: any[],
    meta: IReporteMedidasMeta,
    nroRef: string,
  ): any[] {
    const formatter = new Intl.NumberFormat("de-DE", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    const fmt = (val: any) => formatter.format(Number(val) || 0);
    const totalAcumulado = medidas.reduce(
      (acc, m) => acc + (Number(m?.total_monto) || 0),
      0,
    );
    const usrResp = this.usuario || this.getResponsable() || "SYSTEM";

    const headerCell = (text: string, alignment: string = "left") => ({
      text,
      fontSize: 7.5,
      bold: true,
      color: "#FFFFFF",
      fillColor: "#4A8B89",
      alignment,
      margin: [2, 3, 2, 3],
    });

    const rows = medidas.map((m, idx) => {
      const fillColor = idx % 2 === 0 ? "#FFFFFF" : "#F8FAFC";
      const titular =
        m.titularNombre ||
        `${m.nombres || ""} ${m.apellidos || ""}`.trim() ||
        "S/N";
      const benef = String(m.nombre || m.n_beneficiario || "S/N").toUpperCase();
      const tipo =
        m.tipo_medida_id == 2 || String(m.tipoKey || "") === "INTERESES"
          ? "INT"
          : "AA";
      return [
        { text: String(idx + 1), fontSize: 7.5, alignment: "center", fillColor },
        {
          text: `${titular}\n${this.formatCedula(m.cedula)}`,
          fontSize: 7.2,
          fillColor,
        },
        {
          text: `${benef}\n${this.formatCedula(m.ci_beneficiario)}`,
          fontSize: 7.2,
          fillColor,
        },
        { text: tipo, fontSize: 7.5, bold: true, alignment: "center", fillColor },
        {
          text: String(m.oficio || m.nro_oficio || "S/N"),
          fontSize: 7.2,
          fillColor,
        },
        {
          text: String(m.expediente || m.nro_expediente || "S/N"),
          fontSize: 7.2,
          fillColor,
        },
        {
          text: m.fechaDoc || this.formatFecha(m.f_documento),
          fontSize: 7.2,
          alignment: "center",
          fillColor,
        },
        {
          text: this.getFormaPagoLabel(m.forma_pago_id),
          fontSize: 7,
          alignment: "center",
          fillColor,
        },
        {
          text: fmt(m.total_monto),
          fontSize: 7.5,
          bold: true,
          alignment: "right",
          fillColor,
        },
        {
          text: this.getEstatusLabel(m.status_id),
          fontSize: 7,
          alignment: "center",
          fillColor,
        },
      ];
    });

    rows.push([
      {
        text: `TOTAL CONSOLIDADO (${medidas.length} MEDIDAS)`,
        fontSize: 8,
        bold: true,
        alignment: "right",
        fillColor: "#ECFDF5",
        colSpan: 8,
      } as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {
        text: `Bs. ${fmt(totalAcumulado)}`,
        fontSize: 8.5,
        bold: true,
        alignment: "right",
        fillColor: "#ECFDF5",
        color: "#047857",
      } as any,
      { text: "", fontSize: 7.5, alignment: "center", fillColor: "#ECFDF5" } as any,
    ]);

    return [
      {
        columns: [
          {
            text: `ESTATUS: ${meta.estatusNombre}  |  CATEGORÍA: ${meta.filtroTipo}  |  PERÍODO: ${this.formatFecha(meta.fechaDesde)} al ${this.formatFecha(meta.fechaHasta)}`,
            fontSize: 8.2,
            bold: true,
            color: "#334155",
          },
          {
            text: `REF.: 320.600-${nroRef}  |  REGISTROS: ${medidas.length}`,
            fontSize: 8.2,
            bold: true,
            alignment: "right",
            color: "#047857",
          },
        ],
        margin: [0, 0, 0, 8],
      },
      {
        table: {
          headerRows: 1,
          widths: ["4%", "18%", "18%", "5%", "11%", "11%", "8%", "9%", "9%", "7%"],
          body: [
            [
              headerCell("#", "center"),
              headerCell("Titular / C.I."),
              headerCell("Beneficiario / C.I."),
              headerCell("Tipo", "center"),
              headerCell("Oficio"),
              headerCell("Expediente"),
              headerCell("F. Doc.", "center"),
              headerCell("Forma Pago", "center"),
              headerCell("Monto (Bs.)", "right"),
              headerCell("Estatus", "center"),
            ],
            ...rows,
          ],
        },
        layout: {
          hLineWidth: () => 0.4,
          vLineWidth: () => 0.4,
          hLineColor: () => "#CBD5E1",
          vLineColor: () => "#CBD5E1",
        },
        margin: [0, 0, 0, 12],
      },
      {
        columns: [
          { text: `IPSFA / ${usrResp}`, fontSize: 7.5, color: "#64748B" },
          {
            text: this.getFechaEmisionLarga(),
            fontSize: 8,
            alignment: "right",
            color: "#475569",
          },
        ],
      },
    ];
  }

  private getFechaEmisionLarga(): string {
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
    return `Caracas, ${now.getDate()} de ${meses[now.getMonth()]} de ${now.getFullYear()}`;
  }

  private formatCedula(cedula: any): string {
    if (!cedula) return "N/D";
    const clean = String(cedula).replace(/\D/g, "");
    if (!clean) return String(cedula);
    return `V-${Number(clean).toLocaleString("de-DE")}`;
  }

  private formatFecha(val: any): string {
    if (!val) return "N/A";
    const s = String(val).split("T")[0].split(" ")[0].trim();
    if (!s || s === "1900-01-01") return "N/A";
    const parts = s.split("-");
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    return String(val);
  }

  private getEstatusLabel(statusId: any): string {
    const s = String(statusId ?? "").trim();
    if (s === "220") return "ACTIVO";
    if (s === "221") return "INACTIVO";
    if (s === "222") return "SUSPENDIDA";
    if (s === "223") return "EJECUTADA";
    return s || "N/D";
  }

  private getFormaPagoLabel(formaPagoId: any): string {
    const map: Record<string, string> = {
      "1": "CHEQUE",
      "2": "DEPÓSITO",
      "3": "EFECTIVO",
      "4": "CHEQUE DE GERENCIA",
      "5": "TRANSFERENCIA",
    };
    const key = String(formaPagoId ?? "").trim();
    return map[key] || key || "N/D";
  }

  private getParentescoLabel(parentescoId: any): string {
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
}

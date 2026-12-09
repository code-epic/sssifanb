import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { PrestacionesRoutingModule } from './prestaciones-routing.module';

import { AnticiposComponent } from './anticipos/anticipos.component';
import { FiniquitosComponent } from './finiquitos/finiquitos.component';
import { JudicialesComponent } from './judiciales/judiciales.component';
import { MovimientosComponent } from './movimientos/movimientos.component';
import { OrdenesPagoComponent } from './ordenes-pago/ordenes-pago.component';
import { LotesComponent } from './lotes/lotes.component';
import { ReportesComponent } from './reportes/reportes.component';
import { PatriaComponent } from './patria/patria.component';
import { FideicomitentesComponent } from './fideicomitentes/fideicomitentes.component';
import { SimuladorComponent } from './simulador/simulador.component';

import { NgbDropdownModule, NgbModalModule, NgbTooltipModule } from '@ng-bootstrap/ng-bootstrap';
import { PastelDatepickerComponent } from 'src/app/shared/components/pastel-datepicker/pastel-datepicker.component';
import { DynamicTableComponent } from 'src/app/shared/components/dynamic-table/dynamic-table.component';
import { MailboxLayoutComponent } from 'src/app/shared/components/mailbox-layout/mailbox-layout.component';
import { ScrollingModule } from '@angular/cdk/scrolling';
import { AuditoriaDiscrepanciasComponent } from './fideicomitentes/auditoria-discrepancias/auditoria-discrepancias.component';

import { PuntoCuentaComponent } from './anticipos/pdf/punto-cuenta.component';
import { CartaBancoComponent } from './anticipos/pdf/carta-banco.component';
import { ActaFiniquitoComponent } from './finiquitos/pdf/acta-finiquito.component';
import { CartaBancoFiniquitoComponent } from './finiquitos/pdf/carta-banco-finiquito.component';
import { MedidaJudicialPdfComponent } from './judiciales/pdf/medida-judicial-pdf.component';

@NgModule({
    declarations: [
        AnticiposComponent,
        FiniquitosComponent,
        JudicialesComponent,
        MovimientosComponent,
        OrdenesPagoComponent,
        LotesComponent,
        ReportesComponent,
        PatriaComponent,
        FideicomitentesComponent,
        SimuladorComponent,
        AuditoriaDiscrepanciasComponent
    ],
    imports: [
        CommonModule,
        PrestacionesRoutingModule,
        FormsModule,
        ReactiveFormsModule,
        NgbDropdownModule,
        NgbModalModule,
        NgbTooltipModule,
        PastelDatepickerComponent,
        DynamicTableComponent,
        MailboxLayoutComponent,
        ScrollingModule,
        PuntoCuentaComponent,
        CartaBancoComponent,
        ActaFiniquitoComponent,
        CartaBancoFiniquitoComponent,
        MedidaJudicialPdfComponent
    ]
})
export class PrestacionesModule { }

import { Component } from '@angular/core';
import { ProductStartComponent } from '../../shared/product-start.component';

@Component({
  standalone: true,
  imports: [ProductStartComponent],
  template: `
    <corp-product-start
      title="RTGS"
      subtitle="Virement bancaire temps réel — gros montants, compte à compte."
      productCode="RTGS"
      cta="Initier un RTGS"
      hint="Parcours gateway RTGS (FORM / OTP / validation maker-checker si applicable)."
      backLink="/app/transfers"
      backLabel="Virements"
    />
  `
})
export class RtgsPage {}

import {
  ApplicationConfig,
  APP_INITIALIZER,
  provideBrowserGlobalErrorListeners,
  provideZoneChangeDetection
} from '@angular/core';
import { provideRouter, Router } from '@angular/router';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { providePrimeNG } from 'primeng/config';
import Aura from '@primeuix/themes/aura';
import { MessageService } from 'primeng/api';
import { routes } from './app.routes';
import { authInterceptor } from './core/auth/auth.interceptor';
import { mergePluginRoutes, PluginManagerService } from './core/plugin';
import { TransferPlugin } from './plugins/transfer/transfer.plugin';
import { SwiftPlugin } from './plugins/swift/swift.plugin';
import { RtgsPlugin } from './plugins/rtgs/rtgs.plugin';
import { BillPaymentPlugin } from './plugins/bill-payment/bill-payment.plugin';
import { PaiementEnMassePlugin } from './plugins/paiement-en-masse/paiement-en-masse.plugin';
import { ApprovalsPlugin } from './plugins/approvals/approvals.plugin';
import { BeneficiariesPlugin } from './plugins/beneficiaries/beneficiaries.plugin';
import { ScheduledPlugin } from './plugins/scheduled/scheduled.plugin';
import { MarketplacePlugin } from './plugins/marketplace/marketplace.plugin';
import { StatementsPlugin } from './plugins/statements/statements.plugin';
import { AdminPlugin } from './plugins/admin/admin.plugin';
import { SupportPlugin } from './plugins/support/support.plugin';

function bootstrapPlugins(plugins: PluginManagerService, router: Router) {
  return async () => {
    plugins.register(new TransferPlugin());
    plugins.register(new RtgsPlugin());
    plugins.register(new SwiftPlugin());
    plugins.register(new BillPaymentPlugin());
    plugins.register(new PaiementEnMassePlugin());
    plugins.register(new ApprovalsPlugin());
    plugins.register(new BeneficiariesPlugin());
    plugins.register(new ScheduledPlugin());
    plugins.register(new MarketplacePlugin());
    plugins.register(new StatementsPlugin());
    plugins.register(new AdminPlugin());
    plugins.register(new SupportPlugin());

    await plugins.bootstrap();
    router.resetConfig(mergePluginRoutes(routes, plugins.routes()));
  };
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes),
    provideHttpClient(withInterceptors([authInterceptor])),
    provideAnimationsAsync(),
    providePrimeNG({
      theme: {
        preset: Aura,
        options: {
          darkModeSelector: false
        }
      }
    }),
    MessageService,
    {
      provide: APP_INITIALIZER,
      useFactory: bootstrapPlugins,
      deps: [PluginManagerService, Router],
      multi: true
    }
  ]
};

/**
 * Re-export mapping formulaires — source : `@payment2/gateway-core`.
 * `JourneyField` ≡ `GatewayField`.
 */
export type { GatewayField as JourneyField } from '@payment2/gateway-core';

export {
  displayHtmlFromIntegrationScreen,
  fieldsFromFormioComponents,
  fieldsFromIntegrationScreen,
  fieldsFromProductCollect,
  hiddenDefaultsFromIntegrationScreen,
  isPassThroughForm,
  mapGatewayField,
  mapGatewayFields,
  productJourneyHint,
  productNeedsLocalCollect,
  withoutPendingAmount
} from '@payment2/gateway-core';

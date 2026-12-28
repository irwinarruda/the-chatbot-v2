export interface IMonetaryPrivacyGateway {
  resolveIsMoneyHidden(): boolean;
  persistIsMoneyHidden(isMoneyHidden: boolean): void;
}

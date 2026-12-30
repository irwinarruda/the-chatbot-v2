export type IMonetaryPrivacyGateway = {
  resolveIsMoneyHidden(): boolean;
  persistIsMoneyHidden(isMoneyHidden: boolean): void;
};

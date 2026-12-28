import { container } from "~/client/shared/container";
import type { ServiceCreator } from "~/client/shared/stores/app";

export type PrivacyService = {
  isMoneyHidden: boolean;
  isMoneyPrivacyHydrated: boolean;
  hydrateMoneyPrivacy: () => void;
  toggleMoneyVisibility: () => void;
};

export const createPrivacyService: ServiceCreator<PrivacyService> = (
  set,
  get,
) => ({
  isMoneyHidden: false,
  isMoneyPrivacyHydrated: false,
  hydrateMoneyPrivacy() {
    const { isMoneyPrivacyHydrated } = get();
    if (isMoneyPrivacyHydrated) return;
    set({
      isMoneyHidden: container
        .get("IMonetaryPrivacyGateway")
        .resolveIsMoneyHidden(),
      isMoneyPrivacyHydrated: true,
    });
  },
  toggleMoneyVisibility() {
    const { isMoneyHidden, isMoneyPrivacyHydrated } = get();
    const privacyGateway = container.get("IMonetaryPrivacyGateway");
    let isHidden = isMoneyHidden;
    if (!isMoneyPrivacyHydrated) {
      isHidden = privacyGateway.resolveIsMoneyHidden();
    }
    privacyGateway.persistIsMoneyHidden(!isHidden);
    set({ isMoneyHidden: !isHidden, isMoneyPrivacyHydrated: true });
  },
});

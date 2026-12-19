import { activateOwnerSession, getSavedOwnerSession } from './aiExplain';

export type ProFeature = 'tts' | 'ai' | 'share';
export type ProSource = 'free' | 'owner' | 'play_billing';

export const PLAY_PRO_MONTHLY_SKU = 'folio_pro_monthly';
export const PLAY_PRO_LIFETIME_SKU = 'folio_pro_lifetime';

const OWNER_FLAG_KEY = 'folio.pro.owner.v1';
const PLAY_FLAG_KEY = 'folio.pro.play.v1';
const SIM_FREE_KEY = 'folio.pro.simFree.v1';
const BILLING_METHOD = 'https://play.google.com/billing';

interface DigitalGoodsPurchase {
  itemId: string;
  purchaseToken?: string;
}

interface DigitalGoodsService {
  getDetails: (itemIds: string[]) => Promise<Array<{ itemId: string; price?: { value: string; currency: string } }>>;
  listPurchases: () => Promise<DigitalGoodsPurchase[]>;
}

declare global {
  interface Window {
    getDigitalGoodsService?: (paymentMethod: string) => Promise<DigitalGoodsService>;
  }
}

export async function checkPlayBillingEntitlement(): Promise<boolean> {
  if (typeof window.getDigitalGoodsService !== 'function') {
    return false;
  }
  try {
    const service = await window.getDigitalGoodsService(BILLING_METHOD);
    const purchases = await service.listPurchases();
    return purchases.some(
      (p) => p.itemId === PLAY_PRO_MONTHLY_SKU || p.itemId === PLAY_PRO_LIFETIME_SKU
    );
  } catch {
    return false;
  }
}

export async function purchaseProViaPlayBilling(): Promise<
  'purchased' | 'unavailable' | 'cancelled' | 'error'
> {
  if (
    typeof window.getDigitalGoodsService !== 'function' ||
    typeof window.PaymentRequest === 'undefined'
  ) {
    return 'unavailable';
  }

  try {
    const service = await window.getDigitalGoodsService(BILLING_METHOD);
    const details = await service.getDetails([PLAY_PRO_LIFETIME_SKU]);
    const item = details[0];
    const currency = item?.price?.currency || 'BRL';
    const value = item?.price?.value || '19.90';

    const request = new window.PaymentRequest(
      [
        {
          supportedMethods: BILLING_METHOD,
          data: { sku: PLAY_PRO_LIFETIME_SKU }
        }
      ],
      {
        total: {
          label: 'Folio Pro (Vitalício)',
          amount: { currency, value }
        }
      }
    );

    const response = await request.show();
    await response.complete('success');
    return 'purchased';
  } catch (err) {
    const name = (err as { name?: string })?.name || '';
    if (name === 'AbortError') return 'cancelled';
    return 'error';
  }
}

export class ProAccessController {
  private ownerUnlocked = false;
  private playUnlocked = false;
  private simulateFree = false;

  constructor() {
    try {
      this.ownerUnlocked = localStorage.getItem(OWNER_FLAG_KEY) === '1';
      this.playUnlocked = localStorage.getItem(PLAY_FLAG_KEY) === '1';
      this.simulateFree = localStorage.getItem(SIM_FREE_KEY) === '1';
    } catch {
      this.ownerUnlocked = false;
      this.playUnlocked = false;
      this.simulateFree = false;
    }
  }

  async init(): Promise<void> {
    const savedOwnerSession = await getSavedOwnerSession();
    if (savedOwnerSession) {
      this.setOwnerVerified(true);
    }
    const hasPlay = await checkPlayBillingEntitlement();
    if (hasPlay !== this.playUnlocked) {
      this.playUnlocked = hasPlay;
      this.saveFlag(PLAY_FLAG_KEY, hasPlay);
    }
  }

  setOwnerVerified(isOwner: boolean): void {
    this.ownerUnlocked = isOwner;
    this.saveFlag(OWNER_FLAG_KEY, isOwner);
    if (!isOwner && this.simulateFree) {
      this.simulateFree = false;
      this.saveFlag(SIM_FREE_KEY, false);
    }
  }

  setPlayUnlocked(active: boolean): void {
    this.playUnlocked = active;
    this.saveFlag(PLAY_FLAG_KEY, active);
  }

  get isOwner(): boolean {
    return this.ownerUnlocked;
  }

  get isSimulatingFree(): boolean {
    return this.ownerUnlocked && this.simulateFree;
  }

  setSimulateFree(sim: boolean): void {
    if (!this.ownerUnlocked) return;
    this.simulateFree = sim;
    this.saveFlag(SIM_FREE_KEY, sim);
  }

  get isPro(): boolean {
    if (this.ownerUnlocked && this.simulateFree) return false;
    return this.playUnlocked || this.ownerUnlocked;
  }

  get source(): ProSource {
    if (this.ownerUnlocked && this.simulateFree) return 'free';
    if (this.playUnlocked) return 'play_billing';
    if (this.ownerUnlocked) return 'owner';
    return 'free';
  }

  async purchaseLifetime(): Promise<'purchased' | 'unavailable' | 'cancelled' | 'error'> {
    const result = await purchaseProViaPlayBilling();
    if (result === 'purchased') {
      this.setPlayUnlocked(true);
    }
    return result;
  }

  async restorePurchases(googleAccessToken?: string): Promise<'pro' | 'free'> {
    const hasPlay = await checkPlayBillingEntitlement();
    this.setPlayUnlocked(hasPlay);

    if (googleAccessToken) {
      const status = await activateOwnerSession(googleAccessToken);
      if (status === 'ok') {
        this.setOwnerVerified(true);
      } else if (status === 'not_owner') {
        this.setOwnerVerified(false);
      }
    }
    return this.isPro ? 'pro' : 'free';
  }

  private saveFlag(key: string, val: boolean): void {
    try {
      if (val) localStorage.setItem(key, '1');
      else localStorage.removeItem(key);
    } catch {
      // ignore storage errors
    }
  }
}

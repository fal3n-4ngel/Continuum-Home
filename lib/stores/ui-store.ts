import { create } from 'zustand';
import { getCurrencySymbol } from "@/lib/utils";
import { convertCurrency, DEFAULT_FX_RATES, type FxRatesResponse } from "@/lib/finance/currency";
import { safeLocalStorage } from "@/lib/utils/storage";
import { ConfirmState } from "@/components/modals";

type CurrencyPersister = ((symbol: string) => void) | null;

interface UiState {
  currency: string;
  setCurrency: (c: string) => void;
  syncCurrencyFromServer: (c: string) => void;
  registerCurrencyPersister: (fn: CurrencyPersister) => void;
  _currencyPersister: CurrencyPersister;
  fxRates: Record<string, number>;
  fxLive: boolean;
  fxLoaded: boolean;
  fetchFxRates: () => Promise<void>;
  expenseTab: "ledger" | "subscriptions" | "splits";
  setExpenseTab: (t: "ledger" | "subscriptions" | "splits") => void;
  activeChart: "category" | "trend";
  setActiveChart: (c: "category" | "trend") => void;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  confirmDlg: ConfirmState;
  setConfirmDlg: (dlg: ConfirmState | ((prev: ConfirmState) => ConfirmState)) => void;
  triggerConfirm: (
    title: string,
    message: string,
    onConfirm: () => void,
    isDestructive?: boolean,
    confirmText?: string,
    cancelText?: string
  ) => void;
}

export const useUiStore = create<UiState>((set, get) => ({
  currency: getCurrencySymbol(safeLocalStorage.getItem("phub_currency")),
  _currencyPersister: null,
  registerCurrencyPersister: (fn) => set({ _currencyPersister: fn }),
  syncCurrencyFromServer: (c) => {
    const symbol = getCurrencySymbol(c);
    safeLocalStorage.setItem("phub_currency", symbol);
    set({ currency: symbol });
  },
  setCurrency: (c) => {
    const symbol = getCurrencySymbol(c);
    safeLocalStorage.setItem("phub_currency", symbol);
    set({ currency: symbol });
    get()._currencyPersister?.(symbol);
  },
  fxRates: { ...DEFAULT_FX_RATES },
  fxLive: false,
  fxLoaded: false,
  fetchFxRates: async () => {
    if (get().fxLoaded) return;
    set({ fxLoaded: true });
    try {
      const res = await fetch("/api/fx");
      if (res.ok) {
        const data = (await res.json()) as FxRatesResponse;
        if (data?.rates) {
          set({ fxRates: data.rates, fxLive: Boolean(data.live) });
        }
      }
    } catch {
      // keep fallback rates
    }
  },
  expenseTab: "ledger",
  setExpenseTab: (t) => set({ expenseTab: t }),
  activeChart: "category",
  setActiveChart: (c) => set({ activeChart: c }),
  activeTab: "expenses",
  setActiveTab: (t) => set({ activeTab: t }),
  confirmDlg: {
    isOpen: false,
    title: "",
    message: "",
    onConfirm: () => {},
  },
  setConfirmDlg: (dlg) => set((state) => ({
    confirmDlg: typeof dlg === "function" ? dlg(state.confirmDlg) : dlg,
  })),
  triggerConfirm: (title, message, onConfirm, isDestructive = true, confirmText = "Delete", cancelText = "Cancel") => {
    set({
      confirmDlg: {
        isOpen: true,
        title,
        message,
        onConfirm: () => {
          onConfirm();
          set({ confirmDlg: { isOpen: false, title: "", message: "", onConfirm: () => {} } });
        },
        confirmText,
        cancelText,
        isDestructive,
        variant: "confirm",
      },
    });
  },
}));

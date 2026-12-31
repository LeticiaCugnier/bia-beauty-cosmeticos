import React from "react";
import { CheckCircle2, X } from "lucide-react";
import { toast } from "sonner";
import { getPasswordResetToastContent } from "./password-reset-feedback";

export function showPasswordResetSuccessToast(temporaryPassword: string) {
  const content = getPasswordResetToastContent(temporaryPassword);
  toast.custom(toastId => (
    <div className="success-reset-toast flex w-[min(calc(100vw-2rem),390px)] items-start gap-3 rounded-2xl border border-[#cde9d9] bg-white p-4 text-left shadow-[0_18px_50px_rgba(48,101,74,0.18)]" role="status">
      <div className="success-reset-toast__icon flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e8f7ee] text-[#3c8b60]"><CheckCircle2 className="h-5 w-5" /></div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-[#285f43]">{content.title}</p>
        <p className="mt-1 text-xs leading-5 text-[#668275]">{content.description}</p>
        <div className="mt-2 rounded-lg bg-[#f1faf4] px-2.5 py-2 text-xs text-[#356b4d]"><span className="font-semibold">{content.temporaryPasswordLabel}</span> <code className="font-bold tracking-wide">{content.temporaryPassword}</code></div>
      </div>
      <button type="button" onClick={() => toast.dismiss(toastId)} aria-label="Fechar notificação" className="rounded-md p-1 text-[#7da08d] transition-colors hover:bg-[#eef8f1] hover:text-[#356b4d]"><X className="h-4 w-4" /></button>
    </div>
  ), { duration: content.duration });
}

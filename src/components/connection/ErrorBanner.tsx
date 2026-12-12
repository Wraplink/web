import {useTranslations} from "next-intl";
import {XCircle} from "lucide-react";

export function ErrorBanner({
    message,
    onClose,
}: {
    message: string;
    onClose: () => void;
}) {
    const t = useTranslations("ConnectionPage.ipDialog");
    return (
        <div className="mb-6 flex items-center justify-between gap-4 rounded-2xl border border-red-400/20 bg-red-400/5 px-4 py-3">
            <div className="flex items-center gap-3">
                <XCircle className="h-5 w-5 shrink-0 text-red-400"/>

                <p className="text-sm text-destructive">
                    {message}
                </p>
            </div>

            <button
                type="button"
                aria-label={t("close")}
                onClick={onClose}
                className="size-11 text-lg text-muted-foreground transition hover:text-foreground"
            >
                ×
            </button>
        </div>
    );
}

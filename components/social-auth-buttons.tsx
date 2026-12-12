"use client"

import { useState } from "react"
import styles from "@/app/(site)/account/account.module.css"

function GoogleIcon() {
    return (
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
            <path
                fill="#4285F4"
                d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
            />
            <path
                fill="#34A853"
                d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
            />
            <path
                fill="#FBBC05"
                d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 0 0 0 10.76l3.98-3.09z"
            />
            <path
                fill="#EA4335"
                d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
            />
        </svg>
    )
}

function XIcon() {
    return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="shrink-0">
            <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
    )
}

interface SocialAuthButtonsProps {
    providers: string[]
    linkedProviders?: string[]
    signedIn?: boolean
    nextPath?: string
    disabled?: boolean
    loadingProviders?: boolean
}

const PROVIDERS = [
    { id: "google", label: "Google", Icon: GoogleIcon },
    { id: "x", label: "X", Icon: XIcon },
] as const

export function SocialAuthButtons({
    providers,
    linkedProviders = [],
    signedIn = false,
    nextPath,
    disabled = false,
    loadingProviders = false,
}: SocialAuthButtonsProps) {
    const [pendingProvider, setPendingProvider] = useState<string | null>(null)

    function startOAuth(providerId: string) {
        if (disabled || pendingProvider) return
        setPendingProvider(providerId)
        const target = new URL(`/api/auth/social/${providerId}`, window.location.origin)
        if (nextPath && nextPath.startsWith("/") && !nextPath.startsWith("//")) {
            target.searchParams.set("next", nextPath)
        }
        window.location.assign(target.href)
    }

    return (
        <div className={styles.socialBlock}>
            <div className={styles.socialGrid}>
                {PROVIDERS.map(({ id, label, Icon }) => {
                    const isAvailable = providers.includes(id)
                    const isConnected = signedIn && linkedProviders.includes(id)
                    const isPending = pendingProvider === id
                    const isX = id === "x"

                    if (isConnected) {
                        return (
                            <div
                                key={id}
                                className={`${styles.socialButton} ${styles.socialConnected}`}
                                aria-label={`${label} connected`}
                            >
                                <Icon />
                                <span>{label} connected</span>
                            </div>
                        )
                    }

                    if (!isAvailable) {
                        return (
                            <button
                                key={id}
                                type="button"
                                disabled
                                aria-disabled="true"
                                title={
                                    loadingProviders
                                        ? `Checking ${label} sign-in availability`
                                        : `${label} sign-in is awaiting provider configuration`
                                }
                                className={`${styles.socialButton} ${styles.socialUnavailable}`}
                            >
                                <Icon />
                                <span className={styles.socialText}>
                                    <span>{signedIn ? `Connect ${label}` : `Continue with ${label}`}</span>
                                    {!loadingProviders && (
                                        <span className={styles.socialMeta}>Not yet enabled</span>
                                    )}
                                </span>
                            </button>
                        )
                    }

                    return (
                        <button
                            key={id}
                            type="button"
                            disabled={disabled || Boolean(pendingProvider)}
                            aria-busy={isPending}
                            onClick={() => startOAuth(id)}
                            className={`${styles.socialButton} ${isX ? styles.socialX : styles.socialGoogle}`}
                        >
                            {isPending ? (
                                <span className={styles.spinner} aria-hidden="true" />
                            ) : (
                                <Icon />
                            )}
                            <span>
                                {isPending
                                    ? `Redirecting to ${label}…`
                                    : signedIn
                                      ? `Connect ${label}`
                                      : `Continue with ${label}`}
                            </span>
                        </button>
                    )
                })}
            </div>

            {!signedIn && (
                <div className={styles.socialDivider} role="separator" aria-label="or continue with email">
                    <span>or continue with email</span>
                </div>
            )}
        </div>
    )
}

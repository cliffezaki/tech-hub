"use client"
import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { Menu, X, Search } from "lucide-react"
import { ThemeToggle } from "@/components/theme-toggle"
import { SiteLogo, type LogoSettings } from "@/components/site-logo"
import { ARTICLE_SECTIONS, SECTION_META } from "@/lib/types"
type Item = {
    id: string
    name: string
    href: string
    menu: string
    hidden?: boolean
}
const secondary = new Set(["/about", "/contact", "/advertise"])
const defaults: Item[] = [
    { id: "home", name: "Home", href: "/", menu: "main" },
    ...ARTICLE_SECTIONS.map((s) => ({
        id: s,
        name: SECTION_META[s].navLabel,
        href: `/${s}`,
        menu: "main",
    })),
    { id: "about", name: "About", href: "/about", menu: "main" },
    { id: "contact", name: "Contact", href: "/contact", menu: "main" },
    {
        id: "advertise",
        name: "Advertise With Us",
        href: "/advertise",
        menu: "main",
    },
]
export function Navbar({ siteName = "Tech Hub", identity }: { siteName?: string; identity?: LogoSettings }) {
    const [open, setOpen] = useState(false)
    const [closing, setClosing] = useState(false)
    const [items, setItems] = useState(defaults)
    const [staff, setStaff] = useState(false)
    const [signedIn, setSignedIn] = useState(false)
    const more = useRef<HTMLDetailsElement>(null)
    const pinned = useRef(false)
    useEffect(()=>{
        pinned.current=false
        function dismiss(event:PointerEvent){
            if(more.current && !more.current.contains(event.target as Node)){more.current.open=false;pinned.current=false}
        }
        document.addEventListener("pointerdown",dismiss)
        return ()=>document.removeEventListener("pointerdown",dismiss)
    },[open])
    const path = usePathname()
    const trigger = useRef<HTMLButtonElement>(null)
    const drawer = useRef<HTMLDivElement>(null)
    const primaryHrefs = new Set(["/", ...ARTICLE_SECTIONS.map((s) => `/${s}`)])
    const logo = <SiteLogo settings={identity || { siteName, logoLight: "", logoDark: "", logoSame: "true", logoWidth: "150" }} />
    useEffect(() => {
        fetch("/api/public/navigation")
            .then((r) => r.json())
            .then((d) => {
                if (Array.isArray(d) && d.some((i) => i.menu === "main"))
                    setItems(d.filter((i) => i.menu === "main"))
            })
            .catch(() => {})
        let version = 0
        function sync() {
        const request = ++version
        fetch("/api/auth/me",{cache:"no-store"})
            .then((r) => r.json())
            .then((d) => { if(request!==version)return; setSignedIn(Boolean(d.user)); setStaff(Boolean(d.user) && d.permissions?.length > 0) })
            .catch(() => {})
        }
        sync()
        window.addEventListener("account-changed",sync)
        window.addEventListener("pageshow",sync)
        window.addEventListener("focus",sync)
        return ()=>{version++;window.removeEventListener("account-changed",sync);window.removeEventListener("pageshow",sync);window.removeEventListener("focus",sync)}
    }, [path])
    useEffect(() => {
        if (!closing) return
        // Safety fallback if an animation is interrupted or its end event is missed.
        const timeout = window.setTimeout(() => {
            setOpen(false)
            setClosing(false)
        }, 200)
        return () => window.clearTimeout(timeout)
    }, [closing])
    useEffect(() => {
        if (!open) return
        const returnFocus = trigger.current
        const previous = document.body.style.overflow
        document.body.style.overflow = "hidden"
        drawer.current?.querySelector<HTMLElement>("button")?.focus()
        function key(e: KeyboardEvent) {
            if (e.key === "Escape") { if(more.current?.open){more.current.open=false;pinned.current=false;more.current.querySelector("summary")?.focus()} else setClosing(true) }
            if (e.key === "Tab") {
                const links =
                    drawer.current?.querySelectorAll<HTMLElement>("a,button,summary")
                if (!links?.length) return
                const first = links[0],
                    last = links[links.length - 1]
                if (e.shiftKey && document.activeElement === first) {
                    e.preventDefault()
                    last.focus()
                } else if (!e.shiftKey && document.activeElement === last) {
                    e.preventDefault()
                    first.focus()
                }
            }
        }
        document.addEventListener("keydown", key)
        return () => {
            document.body.style.overflow = previous
            document.removeEventListener("keydown", key)
            returnFocus?.focus()
        }
    }, [open])
    return (
        <>
            <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur">
                <div className="site-container publication-nav grid h-16 grid-cols-[minmax(0,1fr)_auto] items-center gap-4 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
                    <div className="flex items-center justify-self-start gap-2 sm:gap-3">
                        <button
                            ref={trigger}
                            className="shrink-0 rounded p-2 hover:bg-muted"
                            aria-label="Open navigation"
                            aria-expanded={open}
                            aria-controls="main-drawer"
                            onClick={() => {
                                setClosing(false)
                                setOpen(true)
                            }}
                        >
                            <Menu size={23} />
                        </button>
                        <Link
                            href="/"
                            aria-label={`${siteName} home`}
                        >
                            {logo}
                        </Link>
                    </div>
                    <nav
                        className="hidden items-center justify-center gap-5 lg:flex"
                        aria-label="Primary"
                    >
                        {items
                            .filter(
                                (i) => !i.hidden && primaryHrefs.has(i.href)
                            )
                            .map((i) => (
                                <Link
                                    key={i.id}
                                    href={i.href}
                                    aria-current={
                                        path === i.href ? "page" : undefined
                                    }
                                    className={
                                        path === i.href
                                            ? "whitespace-nowrap text-sm font-bold text-foreground"
                                            : "whitespace-nowrap text-sm font-medium text-muted-foreground hover:text-foreground"
                                    }
                                >
                                    {i.href === "/tech-kenya" ? "Kenya" : i.name}
                                </Link>
                            ))}
                    </nav>
                    <div className="flex items-center justify-self-end gap-3">
                        <Link href="/search" aria-label="Search">
                            <Search size={19} />
                        </Link>
                        <ThemeToggle />
                    </div>
                </div>
            </header>
            {open && (
                <div className="fixed inset-0 z-50" data-closing={closing}>
                    <div
                        className="navigation-backdrop absolute inset-0 bg-black/45"
                        onClick={() => setClosing(true)}
                    />
                    <div
                        ref={drawer}
                        id="main-drawer"
                        role="dialog"
                        aria-modal="true"
                        aria-label="Site navigation"
                        className="navigation-drawer absolute inset-y-0 left-0 w-[min(88vw,380px)] overflow-y-auto border-r bg-card p-7 shadow-xl"
                        onAnimationEnd={(event) => {
                            if (closing && event.target === event.currentTarget) {
                                setOpen(false)
                                setClosing(false)
                            }
                        }}
                    >
                        <div className="mb-8 flex items-center justify-between">
                            <Link
                                href="/"
                                aria-label={`${siteName} home`}
                                onClick={() => setClosing(true)}
                            >
                                {logo}
                            </Link>
                            <button
                                onClick={() => setClosing(true)}
                                aria-label="Close navigation"
                            >
                                <X />
                            </button>
                        </div>
                        <nav className="flex flex-col">
                            {items
                                .filter((i) => !i.hidden && !secondary.has(i.href))
                                .map((i) => (
                                    <Link
                                        className="border-b py-3 text-lg font-semibold"
                                        href={i.href}
                                        key={i.id}
                                        onClick={() => setClosing(true)}
                                    >
                                        {i.href === "/tech-kenya" ? "Kenya" : i.name}
                                    </Link>
                                ))}
                            {items.some(i => !i.hidden && secondary.has(i.href)) && <details ref={more} className="border-b" onPointerLeave={e=>{if(e.pointerType==="mouse" && !pinned.current)e.currentTarget.open=false}} onPointerEnter={event => { if (event.pointerType === "mouse") event.currentTarget.open = true }}>
                                <summary onClick={e=>{e.preventDefault();pinned.current=!pinned.current;if(more.current)more.current.open=pinned.current}} className="block cursor-pointer list-none py-3 text-lg font-semibold [&::-webkit-details-marker]:hidden">More <span aria-hidden="true">…</span></summary>
                                <div className="grid pb-3 pl-4">{items.filter(i => !i.hidden && secondary.has(i.href)).map(i => <Link key={i.id} href={i.href} className="py-2 hover:underline" onClick={() => setClosing(true)}>{i.name}</Link>)}</div>
                            </details>}
                            {signedIn ? <details className="mt-5">
                                <summary className="cursor-pointer rounded bg-brand-solid px-4 py-3 font-semibold text-brand-on-solid">My Account</summary>
                                <div className="grid divide-y pl-4">
                                    <Link href="/account" className="py-3" onClick={() => setClosing(true)}>Account settings</Link>
                                    {signedIn && <Link href="/reader" className="py-3" onClick={() => setClosing(true)}>Reading List</Link>}
                                    {staff && <Link href="/admin" className="py-3" onClick={() => setClosing(true)}>Publishing Dashboard</Link>}
                                </div>
                            </details> : <div className="mt-5 flex items-center gap-2 font-semibold text-brand-red"><Link className="py-3" href="/account" prefetch={false} onClick={() => setClosing(true)}>Log In</Link></div>}
                        </nav>
                    </div>
                </div>
            )}
        </>
    )
}

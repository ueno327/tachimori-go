const NAV_GUIDE_KEY = 'rit-nav-guide'
const navGuideParams = new URLSearchParams(location.search)
const forceNavGuide = navGuideParams.get('preview') === 'nav'
const skipNavGuide = navGuideParams.get('preview') === 'tutorial'

const navIntroEl = document.querySelector('#nav-intro')
const navGuideEl = document.querySelector('#nav-guide')
const navGuideCopies = [...document.querySelectorAll('.nav-guide__copy')]
const navGuideHintNext = document.querySelector('.nav-guide__hint[data-hint="next"]')
const navGuideHintStart = document.querySelector('.nav-guide__hint[data-hint="start"]')
const navGuideSpotEl = document.querySelector('.nav-guide__spot')
const navGuideFingerEl = document.querySelector('.nav-guide__finger')
const NAV_GUIDE_TABS = navGuideCopies.map((el) => el.dataset.tab).filter(Boolean)

let navGuidePhase = 'intro'
let navGuideStep = 0
let introTimer = 0
const INTRO_HOLD_MS = 800
const INTRO_FADE_MS = 700
const INTRO_HOLD_REDUCED_MS = 400
const INTRO_FADE_REDUCED_MS = 200

const navGuideDone = () => !forceNavGuide && localStorage.getItem(NAV_GUIDE_KEY) === 'done'

const hideIntro = () => {
    if (!navIntroEl) return
    navIntroEl.hidden = true
    navIntroEl.classList.remove('is-fading')
}

const hideNavGuide = () => {
    if (navGuideEl) navGuideEl.hidden = true
    document.body.classList.remove('nav-guide-intro')
}

const finishNavGuide = () => {
    if (!forceNavGuide) localStorage.setItem(NAV_GUIDE_KEY, 'done')
    document.documentElement.classList.add('nav-guide-done')
    hideIntro()
    hideNavGuide()
}

const tabButton = (tab) => document.querySelector(`.bottom-nav__item[data-tab="${tab}"]`)

const placeOnTab = (tab) => {
    const button = tabButton(tab)
    if (!button || !navGuideFingerEl || !navGuideSpotEl) return
    const rect = button.getBoundingClientRect()
    const pad = 10
    navGuideFingerEl.style.left = `${rect.left + rect.width / 2}px`
    navGuideFingerEl.style.top = `${rect.bottom}px`
    navGuideSpotEl.hidden = false
    navGuideSpotEl.style.left = `${rect.left - pad}px`
    navGuideSpotEl.style.top = `${rect.top - pad}px`
    navGuideSpotEl.style.width = `${rect.width + pad * 2}px`
    navGuideSpotEl.style.height = `${rect.height + pad * 2}px`
}

const hideGuideText = () => {
    navGuideCopies.forEach((el) => { el.hidden = true })
    if (navGuideHintNext) navGuideHintNext.hidden = true
    if (navGuideHintStart) navGuideHintStart.hidden = true
}

const introTiming = () => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    return {
        hold: reduced ? INTRO_HOLD_REDUCED_MS : INTRO_HOLD_MS,
        fade: reduced ? INTRO_FADE_REDUCED_MS : INTRO_FADE_MS,
    }
}

const showTabStep = (index, instant = false) => {
    const tab = NAV_GUIDE_TABS[index]
    if (!tab || !navGuideEl) {
        finishNavGuide()
        return
    }
    navGuidePhase = 'tabs'
    navGuideStep = index
    document.body.classList.remove('nav-guide-intro')
    document.documentElement.classList.remove('nav-guide-done')
    navGuideEl.hidden = false
    navGuideEl.classList.toggle('is-snap', instant)
    navGuideCopies.forEach((el) => {
        el.hidden = el.dataset.tab !== tab
    })
    const last = index === NAV_GUIDE_TABS.length - 1
    if (navGuideHintNext) navGuideHintNext.hidden = last
    if (navGuideHintStart) navGuideHintStart.hidden = !last
    window.ritSetNavVisible?.(true)
    window.ritSetActiveTab?.(tab)
    const pin = () => placeOnTab(tab)
    if (instant) {
        pin()
        requestAnimationFrame(() => {
            pin()
            requestAnimationFrame(() => navGuideEl.classList.remove('is-snap'))
        })
        return
    }
    requestAnimationFrame(() => {
        requestAnimationFrame(pin)
    })
}

const prepareScanGuide = () => {
    if (skipNavGuide || navGuideDone()) return false
    if (document.body.classList.contains('in-tutorial')) return false
    showTabStep(0, true)
    return true
}

const startTabGuide = () => {
    if (skipNavGuide || navGuideDone()) {
        document.documentElement.classList.add('nav-guide-done')
        hideIntro()
        hideNavGuide()
        return
    }
    if (document.body.classList.contains('in-tutorial')) return
    if (navGuidePhase === 'intro') return
    if (navGuidePhase === 'tabs' && navGuideEl && !navGuideEl.hidden) return
    showTabStep(0)
}

const fadeIntroAway = () => {
    if (!navIntroEl || navIntroEl.hidden) return
    const {fade} = introTiming()
    navIntroEl.classList.add('is-fading')
    introTimer = setTimeout(() => {
        hideIntro()
        document.body.classList.remove('nav-guide-intro')
        if (navGuidePhase === 'intro') navGuidePhase = 'after-intro'
        startTabGuide()
    }, fade)
}

const showIntro = () => {
    if (!navIntroEl) return
    navGuidePhase = 'intro'
    document.body.classList.add('nav-guide-intro')
    document.documentElement.classList.remove('nav-guide-done')
    navIntroEl.hidden = false
    navIntroEl.classList.remove('is-fading')
    if (navGuideEl) navGuideEl.hidden = true
    hideGuideText()
    if (navGuideSpotEl) navGuideSpotEl.hidden = true
    clearTimeout(introTimer)
    const {hold} = introTiming()
    introTimer = setTimeout(() => {
        prepareScanGuide()
        requestAnimationFrame(() => {
            requestAnimationFrame(fadeIntroAway)
        })
    }, hold)
}

const advanceNavGuide = () => {
    if (!navGuideEl || navGuideEl.hidden) return
    if (!navIntroEl?.hidden) return
    if (navGuidePhase !== 'tabs') return
    const next = navGuideStep + 1
    if (next >= NAV_GUIDE_TABS.length) {
        window.ritSetActiveTab?.('home')
        finishNavGuide()
        return
    }
    showTabStep(next)
}

if (skipNavGuide || navGuideDone()) {
    hideIntro()
    hideNavGuide()
} else if (navIntroEl) {
    showIntro()
    navGuideEl?.addEventListener('click', advanceNavGuide)
    window.addEventListener('resize', () => {
        if (navGuidePhase !== 'tabs' || navGuideEl?.hidden) return
        const tab = NAV_GUIDE_TABS[navGuideStep]
        if (tab) placeOnTab(tab)
    })
}

window.ritMaybeNavGuide = () => {
    if (navGuidePhase === 'intro' && navIntroEl && !navIntroEl.hidden) {
        prepareScanGuide()
        return
    }
    startTabGuide()
}
window.addEventListener('orientationchange', () => {
    setTimeout(() => {
        if (navGuidePhase !== 'tabs' || navGuideEl?.hidden) return
        const tab = NAV_GUIDE_TABS[navGuideStep]
        if (tab) placeOnTab(tab)
    }, 250)
})

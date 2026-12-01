const countEl = document.querySelector('#count')
const list = document.querySelector('#dex')

const showMessage = (text) => {
    list.replaceChildren()
    const item = document.createElement('li')
    const card = document.createElement('article')
    const message = document.createElement('p')
    message.textContent = text
    card.append(message)
    item.append(card)
    list.append(item)
}

const showEntries = (entries) => {
    countEl.textContent = `${entries.length} 体`
    if (!entries.length) {
        showMessage('まだ集めていない')
        return
    }
    const portraits = {
        ...CHARACTER_PORTRAITS,
    }
    list.replaceChildren(...entries.map((entry) => {
        const item = document.createElement('li')
        const card = document.createElement('article')
        const portraitUrl = portraits[entry.character_id]
        if (portraitUrl) {
            const portrait = document.createElement('img')
            portrait.className = 'portrait'
            portrait.src = portraitUrl
            portrait.alt = entry.characters?.name || entry.character_id
            card.append(portrait)
        }
        const name = document.createElement('h2')
        name.textContent = entry.characters?.name || entry.character_id
        const summary = document.createElement('p')
        summary.textContent = entry.characters?.summary || ''
        const fullness = document.createElement('p')
        fullness.textContent = `満腹度 ${entry.satiety ?? 0}`
        const time = document.createElement('time')
        time.dateTime = entry.caught_at
        time.textContent = `${formatTime(entry.caught_at)} に追加`
        card.append(name, summary, fullness, time)
        item.append(card)
        return item
    }))
}

const localHomeEntries = () => {
    try {
        const raw = JSON.parse(localStorage.getItem('rit-dex-entries') || '[]')
        if (!Array.isArray(raw)) return []
        return raw.map((entry) => ({
            ...entry,
            characters: LOCAL_CHARACTERS.find((row) => row.id === entry.character_id) || null,
        }))
    } catch {
        return []
    }
}

const localStatsRows = () => {
    try {
        const raw = JSON.parse(localStorage.getItem('rit-character-stats') || '[]')
        return Array.isArray(raw) ? raw : []
    } catch {
        return []
    }
}

const entriesWithSatiety = (entries, statsRows) => {
    const satietyById = new Map(statsRows.map((row) => [row.character_id, row.satiety]))
    return (entries || []).map((entry) => ({
        ...entry,
        satiety: satietyById.get(entry.character_id) ?? 0,
    }))
}

const dexFingerprint = (entries) => (entries || [])
    .map((entry) => `${entry.character_id}\0${entry.caught_at || ''}\0${entry.satiety ?? 0}`)
    .join('\n')

const loadDex = () => {
    if (!countEl || !list) return Promise.resolve()
    const cached = entriesWithSatiety(localHomeEntries(), localStatsRows())
    showEntries(cached)
    const stamp = dexFingerprint(cached)
    return Promise.all([fetchDexEntries(), fetchAllStats()]).then(([entriesResult, statsResult]) => {
        if (entriesResult.error || statsResult.error) return
        const merged = entriesWithSatiety(entriesResult.data || [], statsResult.data || [])
        if (dexFingerprint(merged) !== stamp) showEntries(merged)
    })
}

window.ritLoadDex = loadDex

const recentList = document.querySelector('#home-recent')
const foundCountEl = document.querySelector('#home-found-count')
const totalCountEl = document.querySelector('#home-total-count')
const percentEl = document.querySelector('#home-progress-percent')
const progressBarEl = document.querySelector('#home-progress-bar')
const hintEl = document.querySelector('#home-hint')
const nudgeEl = document.querySelector('#home-progress-nudge')
const RECENT_SLOTS = 4

const storyHint = (entries) => {
    if (!entries.length) return STORY_HINTS.empty
    if (entries.length >= RITSUMON_TOTAL) return STORY_HINTS.complete
    const found = new Set(entries.map((entry) => entry.character_id))
    const unfound = LOCAL_CHARACTERS.find((row) => !found.has(row.id))
    return unfound?.hint || 'まだ名前のない気配が、校舎のどこかで息をしている。'
}

const renderHome = (entries) => {
    if (!recentList) return
    const found = entries.length
    const total = RITSUMON_TOTAL
    const percent = total ? Math.round((found / total) * 100) : 0
    foundCountEl.textContent = String(found)
    totalCountEl.textContent = String(total)
    percentEl.textContent = `${percent}%`
    progressBarEl.style.width = `${Math.min(100, percent)}%`
    if (nudgeEl) nudgeEl.hidden = found !== 0

    const recent = [...entries].reverse().slice(0, RECENT_SLOTS)
    recentList.removeAttribute('aria-busy')
    recentList.replaceChildren(...Array.from({length: RECENT_SLOTS}, (_, index) => {
        const item = document.createElement('li')
        const entry = recent[index]
        item.className = 'home-recent__item' + (entry ? ' is-found' : '')
        if (entry) {
            const portraitUrl = CHARACTER_PORTRAITS[entry.character_id]
            if (portraitUrl) {
                const img = document.createElement('img')
                img.src = portraitUrl
                img.alt = entry.characters?.name || entry.character_id
                item.append(img)
            }
        } else {
            const mark = document.createElement('span')
            mark.className = 'home-recent__placeholder'
            mark.setAttribute('aria-hidden', 'true')
            mark.textContent = '?'
            item.append(mark)
        }
        return item
    }))
    if (hintEl) {
        hintEl.classList.remove('is-loading')
        const textEl = hintEl.querySelector('.home-hint__text')
        if (textEl) textEl.textContent = storyHint(entries)
        else hintEl.textContent = storyHint(entries)
    }
}

const homeFingerprint = (entries) => (entries || [])
    .map((entry) => `${entry.character_id}\0${entry.caught_at || ''}`)
    .join('\n')

const loadHome = () => {
    const cached = localHomeEntries()
    renderHome(cached)
    const stamp = homeFingerprint(cached)
    return fetchDexEntries()
        .then((result) => {
            const fresh = result.data || []
            if (homeFingerprint(fresh) !== stamp) renderHome(fresh)
        })
        .catch(() => {})
}

window.ritLoadHome = loadHome
if (!document.querySelector('#dex-screen')) loadDex()
if (document.querySelector('#home-recent') && !document.body.classList.contains('in-tutorial')) {
    loadHome()
}

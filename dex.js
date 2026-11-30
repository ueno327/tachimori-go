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
    const modelByCharacter = {
        emblem: 'assets/character.glb',
    }
    list.replaceChildren(...entries.map((entry) => {
        const item = document.createElement('li')
        const card = document.createElement('article')
        const modelUrl = modelByCharacter[entry.character_id]
        if (modelUrl) {
            card.classList.add('has-model')
            const portrait = document.createElement('canvas')
            portrait.className = 'portrait'
            portrait.dataset.model = modelUrl
            portrait.setAttribute('aria-label', entry.characters?.name || 'キャラクター')
            card.append(portrait)
            if (window.ritMountPortrait) window.ritMountPortrait(portrait)
            else {
                window.ritPortraits = window.ritPortraits || []
                window.ritPortraits.push(portrait)
            }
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

Promise.all([fetchDexEntries(), fetchAllStats()]).then(([entriesResult, statsResult]) => {
    if (entriesResult.error || statsResult.error) {
        countEl.textContent = ''
        showMessage('図鑑を読み込めなかった')
        return
    }
    const satietyById = new Map((statsResult.data || []).map((row) => [row.character_id, row.satiety]))
    showEntries((entriesResult.data || []).map((entry) => ({
        ...entry,
        satiety: satietyById.get(entry.character_id) ?? 0,
    })))
})

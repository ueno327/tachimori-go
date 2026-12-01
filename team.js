const ATTRIBUTES = [
    {code: 'FLAME1', key: 'flame', name: '焔'},
    {code: 'AQUA01', key: 'aqua', name: '碧'},
    {code: 'LEAF01', key: 'leaf', name: '翠'},
]
const previewParams = new URLSearchParams(location.search)
const isTutorialPreview = previewParams.get('preview') === 'tutorial'
const previewAttribute = ATTRIBUTES.find((item) => item.key === previewParams.get('attr'))

const gateEl = document.querySelector('#attr-gate')
const teamMessageEl = document.querySelector('#team-message')
const missionList = document.querySelector('#team-missions')
const badgeEl = document.querySelector('#home-attr-badge')
const attrCards = [...document.querySelectorAll('.attr-card')]
const carouselEl = document.querySelector('#attr-carousel')
const attrStatusEl = document.querySelector('#attr-status')
const navButtons = [...document.querySelectorAll('.attr-carousel__nav')]
const SWIPE_PX = 40
let activeIndex = 0
let dragStartX = null
let didSwipe = false

const attributeByCode = (code) => ATTRIBUTES.find((item) => item.code === code)

const renderAttrBadge = (name) => {
    if (!badgeEl) return
    badgeEl.replaceChildren()
    badgeEl.append('所属 ')
    const mark = document.createElement('span')
    mark.className = 'home-attr-name'
    mark.textContent = name
    badgeEl.append(mark)
}

const showTeamMessage = (text) => {
    if (teamMessageEl) teamMessageEl.textContent = text || ''
}

const applyAttributeTheme = (key) => {
    document.body.classList.remove('attr-flame', 'attr-aqua', 'attr-leaf')
    if (key) document.body.classList.add(`attr-${key}`)
}

const setTutorial = (open) => {
    document.body.classList.toggle('in-tutorial', open)
    if (gateEl) gateEl.hidden = !open
    window.ritSetNavVisible?.(!open)
    if (!open) window.ritLoadHome?.()
}

const renderMissions = (missions) => {
    if (!missionList) return
    if (!missions.length) {
        const empty = document.createElement('li')
        empty.className = 'team-mission is-empty'
        empty.textContent = 'この属性の物語は、まだ始まっていない。'
        missionList.replaceChildren(empty)
        return
    }
    missionList.replaceChildren(...missions.map((mission) => {
        const item = document.createElement('li')
        item.className = 'team-mission' + (mission.is_done ? ' is-done' : '')
        const title = document.createElement('p')
        title.className = 'team-mission__title'
        title.textContent = mission.title
        const story = document.createElement('p')
        story.className = 'team-mission__story'
        story.textContent = mission.story
        const toggle = document.createElement('button')
        toggle.type = 'button'
        toggle.className = 'team-mission__toggle'
        toggle.textContent = mission.is_done ? '達成済み' : '達成する'
        toggle.addEventListener('click', async () => {
            const {error} = await setTeamMissionDone(mission.id, !mission.is_done)
            if (error) {
                showTeamMessage('ミッションを更新できなかった')
                return
            }
            loadTeam()
        })
        item.append(title, story, toggle)
        return item
    }))
}

const enterAttribute = (selected, missions = []) => {
    applyAttributeTheme(selected.key)
    renderAttrBadge(selected.name)
    renderMissions(missions)
    setTutorial(false)
    window.ritEnterHome?.()
    return true
}

const loadTeam = async () => {
    showTeamMessage('')
    if (previewAttribute) {
        enterAttribute(previewAttribute)
        return true
    }
    if (isTutorialPreview) {
        applyAttributeTheme(null)
        setTutorial(true)
        return false
    }
    const localSelected = attributeByCode(readLocalAttribute()?.code)
    if (localSelected) {
        enterAttribute(localSelected)
        fetchMyTeam().then(async ({data: team}) => {
            if (!team?.id) return
            const missions = await fetchTeamMissions(team.id)
            renderAttrBadge(localSelected.name)
            renderMissions(missions.data || [])
        }).catch(() => {})
        return true
    }
    const {data: team, error} = await fetchMyTeam()
    const selected = attributeByCode(team?.join_code)
    if (!selected) {
        applyAttributeTheme(null)
        setTutorial(true)
        if (error) showTeamMessage('属性を読み込めなかった。もう一度選んでみて')
        return false
    }
    writeLocalAttribute(selected)
    const missions = team?.id ? await fetchTeamMissions(team.id) : {data: []}
    return enterAttribute(selected, missions.data || [])
}

const setCarouselIndex = (next) => {
    const total = attrCards.length
    activeIndex = (next + total) % total
    attrCards.forEach((card, index) => {
        const offset = (index - activeIndex + total) % total
        const front = offset === 0
        card.classList.toggle('is-front', front)
        card.classList.toggle('is-right', offset === 1)
        card.classList.toggle('is-left', offset === 2)
        card.tabIndex = front ? 0 : -1
        if (front) card.setAttribute('aria-current', 'true')
        else card.removeAttribute('aria-current')
    })
    const front = attrCards[activeIndex]
    if (attrStatusEl && front) attrStatusEl.textContent = `${front.querySelector('.attr-card__name')?.textContent || ''}が手前です`
}

const rotateCarousel = (step) => {
    setCarouselIndex(activeIndex + step)
}

const pointerX = (event) => {
    if (event.touches && event.touches[0]) return event.touches[0].clientX
    if (event.changedTouches && event.changedTouches[0]) return event.changedTouches[0].clientX
    return event.clientX
}

const onDragStart = (event) => {
    if (event.target.closest('.attr-carousel__nav')) return
    dragStartX = pointerX(event)
    didSwipe = false
}

const onDragEnd = (event) => {
    if (dragStartX == null) return
    const dx = pointerX(event) - dragStartX
    dragStartX = null
    if (Math.abs(dx) < SWIPE_PX) return
    didSwipe = true
    rotateCarousel(dx < 0 ? 1 : -1)
}

if (carouselEl) {
    carouselEl.addEventListener('touchstart', onDragStart, {passive: true})
    carouselEl.addEventListener('touchend', onDragEnd)
    carouselEl.addEventListener('mousedown', onDragStart)
    window.addEventListener('mouseup', onDragEnd)
}

for (const button of navButtons) {
    button.addEventListener('click', (event) => {
        event.preventDefault()
        rotateCarousel(Number(button.dataset.dir) || 0)
    })
}

for (const card of attrCards) {
    card.addEventListener('click', async (event) => {
        if (didSwipe) {
            didSwipe = false
            event.preventDefault()
            return
        }
        if (!card.classList.contains('is-front')) return
        if (isTutorialPreview) return
        const selected = attributeByCode(card.dataset.code)
        if (!selected) return
        writeLocalAttribute(selected)
        enterAttribute(selected)
        attrCards.forEach((item) => { item.disabled = true })
        try {
            await joinTeam(selected.code)
            const {data: team} = await fetchMyTeam()
            if (team?.id) {
                const missions = await fetchTeamMissions(team.id)
                renderMissions(missions.data || [])
            }
        } catch {
            // 通信に失敗しても、選んだ属性でホームへ進む
        } finally {
            attrCards.forEach((item) => { item.disabled = false })
        }
    })
}

setCarouselIndex(0)

window.ritLoadTeam = loadTeam
window.ritHasAttribute = () => !document.body.classList.contains('in-tutorial')

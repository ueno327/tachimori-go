const ATTRIBUTES = [
    {code: 'FLAME1', key: 'flame', name: '焔'},
    {code: 'AQUA01', key: 'aqua', name: '碧'},
    {code: 'LEAF01', key: 'leaf', name: '翠'},
]
const isTutorialPreview = new URLSearchParams(location.search).get('preview') === 'tutorial'

const gateEl = document.querySelector('#attr-gate')
const teamMessageEl = document.querySelector('#team-message')
const missionList = document.querySelector('#team-missions')
const badgeEl = document.querySelector('#home-attr-badge')
const attrCards = [...document.querySelectorAll('.attr-card')]

const attributeByCode = (code) => ATTRIBUTES.find((item) => item.code === code)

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
    if (badgeEl) badgeEl.textContent = `所属  ${selected.name}`
    renderMissions(missions)
    setTutorial(false)
    window.ritEnterHome?.()
    return true
}

const loadTeam = async () => {
    showTeamMessage('')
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
            if (badgeEl) badgeEl.textContent = `所属  ${localSelected.name}`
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

for (const card of attrCards) {
    card.addEventListener('click', async () => {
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

window.ritLoadTeam = loadTeam
window.ritHasAttribute = () => !document.body.classList.contains('in-tutorial')

const DEVICE_KEY = 'rit-device-id'
const DEX_KEY = 'rit-dex-entries'
const STATS_KEY = 'rit-character-stats'
const ATTR_KEY = 'rit-attribute'
const SUPABASE_URL = 'https://vfajjrwlzyfixmwqthaj.supabase.co'
const SUPABASE_KEY = 'sb_publishable_KSTzf-G8swB1G7mD6X1L3Q_gk4-2y_h'

const RITSUMON_TOTAL = 10

const CHARACTER_PORTRAITS = {
    emblem: 'assets/emblem-portrait.jpg',
}

const LOCAL_CHARACTERS = [
    {
        id: 'emblem',
        name: '未来型R回路エンブレム',
        summary: '',
        marker_name: '未来型R回路エンブレム',
        hint: '校章が灯るたび、誰かが残した未来の設計図が、静かに目を覚ます。',
    },
]

const STORY_HINTS = {
    empty: 'まだリツモンを見つけていない。放課後の廊下が、誰かの名前を呼んでいる——その先に、最初のリツモンがいる。',
    complete: '図鑑のページは、ひとまず閉じられた。次の物語は、まだ白紙のまま待っている。',
}

const nfc = (value) => String(value || '').normalize('NFC')

const deviceId = () => {
    let id = localStorage.getItem(DEVICE_KEY)
    if (!id) {
        id = crypto.randomUUID()
        localStorage.setItem(DEVICE_KEY, id)
    }
    return id
}

const db = window.supabase
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
        global: {headers: {'x-device-id': deviceId()}},
    })
    : null

const readLocal = (key, fallback) => {
    try {
        return JSON.parse(localStorage.getItem(key) || '') || fallback
    } catch {
        return fallback
    }
}

const writeLocal = (key, value) => {
    localStorage.setItem(key, JSON.stringify(value))
}

const localDex = () => readLocal(DEX_KEY, [])
const localStats = () => readLocal(STATS_KEY, [])

const READ_TIMEOUT_MS = 3000
const WRITE_TIMEOUT_MS = 8000

const withTimeout = (promise, ms = WRITE_TIMEOUT_MS) => Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms)),
])

const formatTime = (iso) => {
    if (!iso) return 'まだない'
    return new Date(iso).toLocaleString('ja-JP', {
        month: 'numeric',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    })
}

const characterByMarker = (markerName) => LOCAL_CHARACTERS.find((row) => (
    nfc(row.marker_name) === nfc(markerName) || row.id === markerName
)) || null

const fetchDexEntries = async () => {
    const fallback = {
        data: localDex().map((entry) => ({
            ...entry,
            characters: LOCAL_CHARACTERS.find((row) => row.id === entry.character_id) || null,
        })),
        error: null,
    }
    if (!db) return fallback
    try {
        const result = await withTimeout(
            db.from('dex_entries')
                .select('character_id, caught_at, characters(name, summary)')
                .order('caught_at', {ascending: true}),
            READ_TIMEOUT_MS,
        )
        if (result.error) return fallback
        if (result.data?.length) {
            writeLocal(DEX_KEY, result.data.map((entry) => ({
                character_id: entry.character_id,
                caught_at: entry.caught_at,
            })))
        }
        return result
    } catch {
        return fallback
    }
}

const fetchCharacterByMarker = async (markerName) => {
    if (db) {
        try {
            const result = await withTimeout(
                db.from('characters').select('id, name, marker_name'),
                READ_TIMEOUT_MS,
            )
            const hit = (result.data || []).find((row) => (
                nfc(row.marker_name) === nfc(markerName) || row.id === markerName
            ))
            if (hit) return {data: {id: hit.id, name: hit.name}, error: null}
        } catch {
            // local fallback below
        }
    }
    const local = characterByMarker(markerName)
    return {data: local && {id: local.id, name: local.name}, error: local ? null : {message: 'character not found'}}
}

const fetchCharacterStats = async (characterId) => {
    if (db) {
        try {
            const result = await withTimeout(
                db.from('character_stats')
                    .select('satiety, feed_count, last_fed_at')
                    .eq('character_id', characterId)
                    .maybeSingle(),
                READ_TIMEOUT_MS,
            )
            if (!result.error) return result
        } catch {
            // local fallback below
        }
    }
    const row = localStats().find((item) => item.character_id === characterId) || null
    return {data: row, error: null}
}

const fetchAllStats = async () => {
    if (db) {
        try {
            const result = await withTimeout(
                db.from('character_stats').select('character_id, satiety, feed_count'),
                READ_TIMEOUT_MS,
            )
            if (!result.error) return result
        } catch {
            // local fallback below
        }
    }
    return {data: localStats(), error: null}
}

const makeJoinCode = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
    return Array.from({length: 6}, () => chars[Math.floor(Math.random() * chars.length)]).join('')
}

const fetchMyTeam = async () => {
    if (!db) return {data: null, error: {message: 'db missing'}}
    try {
        const result = await withTimeout(
            db.from('team_members')
                .select('team_id, teams(id, name, join_code)')
                .eq('device_id', deviceId())
                .maybeSingle(),
            READ_TIMEOUT_MS,
        )
        if (result.error) return result
        return {data: result.data?.teams || null, error: null}
    } catch (error) {
        return {data: null, error}
    }
}

const createTeam = async (name) => {
    if (!db) return {data: null, error: {message: 'db missing'}}
    const trimmed = name.trim()
    if (!trimmed) return {data: null, error: {message: 'name empty'}}
    try {
        let team = null
        let lastError = null
        for (let i = 0; i < 5; i += 1) {
            const inserted = await withTimeout(
                db.from('teams')
                    .insert({
                        name: trimmed.slice(0, 40),
                        join_code: makeJoinCode(),
                        created_by: deviceId(),
                    })
                    .select('id, name, join_code')
                    .single(),
            )
            if (!inserted.error) {
                team = inserted.data
                break
            }
            lastError = inserted.error
        }
        if (!team) return {data: null, error: lastError}
        const member = await withTimeout(
            db.from('team_members').upsert({
                device_id: deviceId(),
                team_id: team.id,
            }),
        )
        if (member.error) return {data: null, error: member.error}
        return {data: team, error: null}
    } catch (error) {
        return {data: null, error}
    }
}

const readLocalAttribute = () => {
    try {
        return JSON.parse(localStorage.getItem(ATTR_KEY) || '') || null
    } catch {
        return null
    }
}

const writeLocalAttribute = (attribute) => {
    localStorage.setItem(ATTR_KEY, JSON.stringify(attribute))
}

const joinTeam = async (code) => {
    if (!db) return {data: null, error: {message: 'db missing'}}
    try {
        const result = await withTimeout(
            db.rpc('join_team_by_code', {
                p_code: code.trim(),
                p_device_id: deviceId(),
            }),
            4000,
        )
        return result
    } catch (error) {
        return {data: null, error}
    }
}

const leaveTeam = async () => {
    if (!db) return {error: {message: 'db missing'}}
    try {
        return await withTimeout(
            db.from('team_members').delete().eq('device_id', deviceId()),
        )
    } catch (error) {
        return {error}
    }
}

const fetchTeamMissions = async (teamId) => {
    if (!db) return {data: [], error: {message: 'db missing'}}
    try {
        return await withTimeout(
            db.from('team_missions')
                .select('id, title, story, is_done, created_at')
                .eq('team_id', teamId)
                .order('created_at', {ascending: true}),
            READ_TIMEOUT_MS,
        )
    } catch (error) {
        return {data: [], error}
    }
}

const addTeamMission = async (teamId, title, story) => {
    if (!db) return {error: {message: 'db missing'}}
    try {
        return await withTimeout(
            db.from('team_missions').insert({
                team_id: teamId,
                title: title.trim().slice(0, 80),
                story: story.trim().slice(0, 400),
            }),
        )
    } catch (error) {
        return {error}
    }
}

const setTeamMissionDone = async (missionId, isDone) => {
    if (!db) return {error: {message: 'db missing'}}
    try {
        return await withTimeout(
            db.from('team_missions').update({is_done: isDone}).eq('id', missionId),
        )
    } catch (error) {
        return {error}
    }
}

const saveDexEntryLocal = (characterId) => {
    const entries = localDex()
    if (entries.some((entry) => entry.character_id === characterId)) {
        return {duplicate: true}
    }
    entries.push({
        character_id: characterId,
        caught_at: new Date().toISOString(),
    })
    writeLocal(DEX_KEY, entries)
    return {duplicate: false}
}

const DEVICE_KEY = 'rit-device-id'
const DEX_KEY = 'rit-dex-entries'
const STATS_KEY = 'rit-character-stats'
const SUPABASE_URL = 'https://vfajjrwlzyfixmwqthaj.supabase.co'
const SUPABASE_KEY = 'sb_publishable_KSTzf-G8swB1G7mD6X1L3Q_gk4-2y_h'

const LOCAL_CHARACTERS = [
    {
        id: 'emblem',
        name: '未来型R回路エンブレム',
        summary: '',
        marker_name: '未来型R回路エンブレム',
    },
]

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

const withTimeout = (promise, ms = 8000) => Promise.race([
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
        )
        if (result.error) return fallback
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
            )
            if (!result.error) return result
        } catch {
            // local fallback below
        }
    }
    return {data: localStats(), error: null}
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

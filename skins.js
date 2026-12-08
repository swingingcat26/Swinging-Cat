const STORAGE_UNLOCKED_KEY = 'unlockedSkinParts_v1';
const STORAGE_EQUIPPED_KEY = 'equippedSkin_v1';

const POSES = ['flying', 'attached', 'falling', 'slipping'];
const SLOTS = ['head', 'body', 'tail'];

let skinParts = {
    flying: { head: [], body: [], tail: [] },
    attached: { head: [], body: [], tail: [] },
    falling: { head: [], body: [], tail: [] },
    slipping: { head: [], body: [], tail: [] }
};

let isInitialized = false;
let initPromise = null;
const imageCache = new Map();

function loadImage(src) {
    if (imageCache.has(src)) return imageCache.get(src);
    const img = new Image();
    img.src = src;
    imageCache.set(src, img);
    return img;
}

function enrichPoseData(rawData) {
    const enriched = {};
    for (const pose of POSES) {
        const poseObj = rawData?.[pose] || {};
        enriched[pose] = {};
        for (const slot of SLOTS) {
            enriched[pose][slot] = (poseObj[slot] || []).map(part => {
                const prob = Number(part.prob);
                const scoreThreshold = prob > 0 ? (1 / prob) * 10 : Infinity;
                return {
                    ...part,
                    prob,
                    requiredScore: Math.ceil(scoreThreshold),
                    value: Number(scoreThreshold.toFixed(2))
                };
            });
        }
    }
    return enriched;
}

export function initSkins(jsonUrl = './skins.json') {
    if (isInitialized) return Promise.resolve(skinParts);
    if (initPromise) return initPromise;

    initPromise = fetch(jsonUrl)
        .then(res => {
            if (!res.ok) {
                throw new Error(`Errore nel caricamento di ${jsonUrl}: ${res.status}`);
            }
            return res.json();
        })
        .then(data => {
            skinParts = enrichPoseData(data);
            isInitialized = true;
            preloadSkinAssets();
            return skinParts;
        });

    return initPromise;
}

export function getSkinParts() {
    return skinParts;
}

export function preloadSkinAssets() {
    for (const pose of POSES) {
        for (const slot of SLOTS) {
            for (const part of (skinParts[pose]?.[slot] || [])) {
                if (part.src) loadImage(part.src);
            }
        }
    }
}

export function getUnlockedParts() {
    try {
        const raw = localStorage.getItem(STORAGE_UNLOCKED_KEY);
        if (raw) return JSON.parse(raw);
    } catch (_) {}
    return {
        head: [],
        body: [],
        tail: []
    };
}

export function saveUnlockedParts(unlocked) {
    localStorage.setItem(STORAGE_UNLOCKED_KEY, JSON.stringify(unlocked));
}

export function getEquippedSkin() {
    try {
        const raw = localStorage.getItem(STORAGE_EQUIPPED_KEY);
        if (raw) return JSON.parse(raw);
    } catch (_) {}
    return { head: '', body: '', tail: '' };
}

export function saveEquippedSkin(equipped) {
    localStorage.setItem(STORAGE_EQUIPPED_KEY, JSON.stringify(equipped));
}

export function getPartById(slot, id, pose = 'attached') {
    const list = skinParts[pose]?.[slot]?.length
        ? skinParts[pose][slot]
        : (skinParts.flying?.[slot] || []);
    return list.find(p => p.id === id) || list[0] || null;
}

export function rollPart(slot, { onlyUnlocked = false, pose = 'attached' } = {}) {
    const list = skinParts[pose]?.[slot]?.length
        ? skinParts[pose][slot]
        : (skinParts.flying?.[slot] || []);
    if (list.length === 0) return null;

    const unlockedIds = new Set(getUnlockedParts()[slot] || []);
    const filtered = list.filter(p => !onlyUnlocked || unlockedIds.has(p.id));
    const candidates = filtered.length > 0 ? filtered : list;

    const totalProb = candidates.reduce((acc, p) => acc + p.prob, 0);
    let r = Math.random() * totalProb;

    for (const part of candidates) {
        r -= part.prob;
        if (r <= 0) return part;
    }
    return candidates[candidates.length - 1];
}

export function generateRandomSkinCombination(options = {}) {
    const head = rollPart('head', options);
    const body = rollPart('body', options);
    const tail = rollPart('tail', options);

    const requiredScore = Math.max(
        head?.requiredScore ?? 0,
        body?.requiredScore ?? 0,
        tail?.requiredScore ?? 0
    );
    const totalValue = (head?.value ?? 0) + (body?.value ?? 0) + (tail?.value ?? 0);

    return {
        parts: { head, body, tail },
        requiredScore,
        totalValue
    };
}

export function checkAndUnlockByScore(currentScore) {
    const unlocked = getUnlockedParts();
    const newlyUnlocked = [];

    for (const pose of POSES) {
        for (const slot of SLOTS) {
            const set = new Set(unlocked[slot] || []);
            for (const part of (skinParts[pose]?.[slot] || [])) {
                if (currentScore >= part.requiredScore && !set.has(part.id)) {
                    set.add(part.id);
                    newlyUnlocked.push({ slot, part, pose });
                }
            }
            unlocked[slot] = Array.from(set);
        }
    }

    if (newlyUnlocked.length > 0) {
        saveUnlockedParts(unlocked);
    }
    return newlyUnlocked;
}

const SLOT_LAYOUT = {
    flying: {
        tail: { x: -0.15, y: 0.25, wScale: 0.65, hScale: 0.45 },
        body: { x: 0.0,  y: 0.05, wScale: 0.85, hScale: 0.65 },
        head: { x: 0.12, y: -0.25, wScale: 0.70, hScale: 0.50 }
    },
    attached: {
        tail: { x: 0.14, y: 0.44, wScale: 0.75, hScale: 0.6 },
        body: { x: -0.22,  y: 0.08, wScale: 1, hScale: 0.9 },
        head: { x: -0.25, y: -0.18, wScale: 0.75, hScale: 0.40 }
    },
    falling: {
        tail: { x: -0.12, y: -0.22, wScale: 0.65, hScale: 0.45 },
        body: { x: 0.0,  y: 0.0,   wScale: 0.85, hScale: 0.65 },
        head: { x: 0.08, y: 0.25,  wScale: 0.70, hScale: 0.50 }
    },
    slipping: {
        tail: { x: 0.14, y: 0.44, wScale: 0.75, hScale: 0.6 },
        body: { x: -0.22,  y: 0.08, wScale: 1, hScale: 0.9 },
        head: { x: -0.25, y: -0.18, wScale: 0.75, hScale: 0.40 }
    }
};

export function drawComposedCat(ctx, width, height, skinIds = getEquippedSkin(), pose = 'attached', fallbackImg = null) {
    if (!isInitialized) return;

    // In drawComposedCat(ctx, width, height, skinIds = getEquippedSkin(), pose = 'attached', fallbackImg = null)
if (skinIds?.src) {
    const img = loadImage(skinIds.src);
    if (img.complete && img.naturalHeight !== 0) {
        ctx.drawImage(img, -width / 2, -height / 2, width, height);
    } else if (fallbackImg && fallbackImg.complete && fallbackImg.naturalHeight !== 0) {
        ctx.drawImage(fallbackImg, -width / 2, -height / 2, width, height);
    }
    return;
}

    const drawOrder = ['body', 'tail', 'head'];
    const poseLayout = SLOT_LAYOUT[pose] || SLOT_LAYOUT.flying;
    let drewAnyPart = false;

    for (const slot of drawOrder) {
        const part = getPartById(slot, skinIds[slot], pose);
        if (!part || !part.src) continue;

        const img = loadImage(part.src);
        if (img.complete && img.naturalHeight !== 0) {
            const baseLayout = poseLayout[slot] || { x: 0, y: 0, wScale: 1, hScale: 1 };
            const offsetX = (part.offsetX ?? baseLayout.x) * width;
            const offsetY = (part.offsetY ?? baseLayout.y) * height;
            const partW = width * (part.wScale ?? part.scale ?? baseLayout.wScale);
            const partH = height * (part.hScale ?? part.scale ?? baseLayout.hScale);

            ctx.save();
            ctx.filter = part.filter && part.filter !== 'none' ? part.filter : 'none';
            ctx.drawImage(
                img,
                offsetX - partW / 2,
                offsetY - partH / 2,
                partW,
                partH
            );
            ctx.restore();
            drewAnyPart = true;
        }
    }

    if (!drewAnyPart && fallbackImg && fallbackImg.complete && fallbackImg.naturalHeight !== 0) {
        const activeHead = getPartById('head', skinIds.head, pose);
        ctx.save();
        ctx.filter = activeHead?.filter && activeHead.filter !== 'none' ? activeHead.filter : 'none';
        ctx.drawImage(fallbackImg, -width / 2, -height / 2, width, height);
        ctx.restore();
    }
}
export function hasUnlockedAnySkin() {
    const unlocked = getUnlockedParts();
    return (
        (unlocked.head && unlocked.head.length > 0) ||
        (unlocked.body && unlocked.body.length > 0) ||
        (unlocked.tail && unlocked.tail.length > 0)
    );
}

export const DEFAULT_SKIN = { head: '', body: '', tail: '' };

export function isDefaultSkin(skin = getEquippedSkin()) {
    if (skin?.src) return false;
    const hasAnyNonDefault =
        (skin?.head && skin.head !== DEFAULT_SKIN.head) ||
        (skin?.body && skin.body !== DEFAULT_SKIN.body) ||
        (skin?.tail && skin.tail !== DEFAULT_SKIN.tail);
    return !hasAnyNonDefault;
}

export function resetToDefaultSkin() {
    const def = { ...DEFAULT_SKIN };
    saveEquippedSkin(def);
    return def;
}

const STORAGE_TARGET_KEY = 'currentSkinUnlockTarget_v1';

function pickWeightedLockedPart(pose = 'attached') {
    const unlocked = getUnlockedParts();
    const allUnlockedIds = new Set([
        ...(unlocked.head || []),
        ...(unlocked.body || []),
        ...(unlocked.tail || [])
    ]);

    const pool = [];
    for (const slot of SLOTS) {
        const list = skinParts[pose]?.[slot]?.length
            ? skinParts[pose][slot]
            : (skinParts.flying?.[slot] || []);

        for (const part of list) {
            const weight = Number(part.prob);
            if (!allUnlockedIds.has(part.id) && Number.isFinite(weight) && weight > 0) {
                pool.push({ slot, part, weight });
            }
        }
    }

    if (pool.length === 0) return null;

    const totalWeight = pool.reduce((sum, item) => sum + item.weight, 0);
    let r = Math.random() * totalWeight;

    for (const item of pool) {
        r -= item.weight;
        if (r <= 0) {
            return {
                slot: item.slot,
                id: item.part.id,
                name: item.part.name,
                prob: item.weight,
                requiredScore: item.part.requiredScore
            };
        }
    }

    const last = pool[pool.length - 1];
    return {
        slot: last.slot,
        id: last.part.id,
        name: last.part.name,
        prob: last.weight,
        requiredScore: last.part.requiredScore
    };
}

export function getOrCreateUnlockTarget(pose = 'attached') {
    try {
        const raw = localStorage.getItem(STORAGE_TARGET_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && parsed.id && typeof parsed.requiredScore === 'number') {
                const unlocked = getUnlockedParts();
                const alreadyUnlocked = (unlocked[parsed.slot] || []).includes(parsed.id);
                if (!alreadyUnlocked) return parsed;
            }
        }
    } catch (_) {}

    const nextTarget = pickWeightedLockedPart(pose);
    if (nextTarget) {
        localStorage.setItem(STORAGE_TARGET_KEY, JSON.stringify(nextTarget));
    } else {
        localStorage.removeItem(STORAGE_TARGET_KEY);
    }
    return nextTarget;
}

export function checkTargetUnlockByScore(currentScore, pose = 'attached') {
    const newlyUnlocked = [];
    let target = getOrCreateUnlockTarget(pose);

    while (target && currentScore >= target.requiredScore) {
        const unlocked = getUnlockedParts();
        const set = new Set(unlocked[target.slot] || []);
        set.add(target.id);
        unlocked[target.slot] = Array.from(set);
        saveUnlockedParts(unlocked);

        const partObj = getPartById(target.slot, target.id, pose);
        newlyUnlocked.push({ slot: target.slot, part: partObj || target, pose });

        localStorage.removeItem(STORAGE_TARGET_KEY);
        target = getOrCreateUnlockTarget(pose);
    }

    return { newlyUnlocked, currentTarget: target };
}

const STORAGE_UNLOCKED_COMBOS_KEY = 'unlockedSkinCombos_v1';
const STORAGE_COMBO_TARGET_KEY = 'currentComboUnlockTarget_v1';

export function getComboKey(headId, bodyId, tailId) {
    return `${headId}|${bodyId}|${tailId}`;
}

export function getUnlockedCombos() {
    try {
        const raw = localStorage.getItem(STORAGE_UNLOCKED_COMBOS_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) return parsed;
        }
    } catch (_) {}
    return [];
}

export function saveUnlockedCombos(combos) {
    localStorage.setItem(STORAGE_UNLOCKED_COMBOS_KEY, JSON.stringify(combos));
}

function buildAllCombinations(pose = 'attached') {
    const heads = skinParts[pose]?.head?.length ? skinParts[pose].head : (skinParts.attached?.head || []);
    const bodies = skinParts[pose]?.body?.length ? skinParts[pose].body : (skinParts.attached?.body || []);
    const tails = skinParts[pose]?.tail?.length ? skinParts[pose].tail : (skinParts.attached?.tail || []);

    const combos = [];
    for (const h of heads) {
        for (const b of bodies) {
            for (const t of tails) {
                const prob = Number(h.prob) * Number(b.prob) * Number(t.prob);
if (!Number.isFinite(prob) || prob <= 0) continue;

const requiredScore = computeFixedRequiredScore(prob);

combos.push({
    key: getComboKey(h.id, b.id, t.id),
    skin: { head: h.id, body: b.id, tail: t.id },
    names: { head: h.name, body: b.name, tail: t.name },
    prob,
    requiredScore
});
            }
        }
    }
    return combos;
}

const TIER_WEIGHTS = {
    'Mythic': 0.03,
    'Super Rare': 0.10,
    'Rare': 0.22,
    'Common': 0.65
};

function getRarityTierFromCbrtProb(cbrtProb) {
    if (cbrtProb <= 0.125) return 'Mythic';
    if (cbrtProb > 0.125 && cbrtProb < 0.2) return 'Super Rare';
    if (cbrtProb >= 0.2 && cbrtProb <= 0.3) return 'Rare';
    return 'Common';
}

function pickFromWeightedList(items, getWeight) {
    const total = items.reduce((sum, item) => sum + Math.max(0, Number(getWeight(item)) || 0), 0);
    if (total <= 0) {
        return items[Math.floor(Math.random() * items.length)];
    }

    let r = Math.random() * total;
    for (const item of items) {
        r -= Math.max(0, Number(getWeight(item)) || 0);
        if (r <= 0) return item;
    }
    return items[items.length - 1];
}

function getScoreMultiplierByHighScore(highScore = 0) {
    const best = Number(highScore) || 0;
    if (best > 100) return 200;
    if (best > 50) return 70;
    if (best > 10) return 20;
    return 10;
}

function computeFixedRequiredScore(prob, highScore = 0) {
    const p = Number(prob);
    if (!Number.isFinite(p) || p <= 0) return Infinity;
    const cbrtProb = Math.cbrt(p);
    const multiplier = getScoreMultiplierByHighScore(highScore);
    return Math.max(1, Math.ceil((1 / cbrtProb) * multiplier));
}

export function getOrCreateComboTarget(pose = 'attached', playerBestScore = 0) {
    const allCombos = buildAllCombinations(pose);
    if (allCombos.length === 0) return null;

    const unlockedSet = new Set(getUnlockedCombos());
    const lockedCombos = allCombos.filter(c => !unlockedSet.has(c.key));
    if (lockedCombos.length === 0) {
        localStorage.removeItem(STORAGE_COMBO_TARGET_KEY);
        setFailedAttempts(0);
        return null;
    }

    try {
        const raw = localStorage.getItem(STORAGE_COMBO_TARGET_KEY);
        if (raw) {
            const saved = JSON.parse(raw);
            const stillValid = lockedCombos.find(c => c.key === saved?.key);
            if (stillValid) {
    const hasSavedRequiredScore =
        typeof saved.requiredScore === 'number' && Number.isFinite(saved.requiredScore);
    const fixedSaved = {
        ...saved,
        prob: stillValid.prob,
        requiredScore: hasSavedRequiredScore
            ? saved.requiredScore
            : computeFixedRequiredScore(stillValid.prob, playerBestScore)
    };
    localStorage.setItem(STORAGE_COMBO_TARGET_KEY, JSON.stringify(fixedSaved));
    return fixedSaved;
}
        }
    } catch (_) {}

    const buckets = {
        'Common': [],
        'Rare': [],
        'Super Rare': [],
        'Mythic': []
    };

    for (const combo of lockedCombos) {
        const cbrtProb = Math.cbrt(combo.prob);
        const tier = getRarityTierFromCbrtProb(cbrtProb);
        buckets[tier].push({ ...combo, cbrtProb, tier });
    }

    const availableTiers = Object.keys(buckets).filter(tier => buckets[tier].length > 0);
    const chosenTier = pickFromWeightedList(availableTiers, tier => TIER_WEIGHTS[tier] ?? 0);
    const picked = pickFromWeightedList(buckets[chosenTier], combo => combo.prob);
const fixedTarget = {
    ...picked,
    requiredScore: computeFixedRequiredScore(picked.prob, playerBestScore)
};
localStorage.setItem(STORAGE_COMBO_TARGET_KEY, JSON.stringify(fixedTarget));
return fixedTarget;
}

export function checkComboUnlockByScore(currentScore, pose = 'attached', playerBestScore = currentScore) {
    const newlyUnlocked = [];
    const bestRef = Math.max(Number(playerBestScore) || 0, Number(currentScore) || 0);
    let target = getOrCreateComboTarget(pose, bestRef);

    while (target && currentScore >= target.requiredScore) {
        const unlocked = getUnlockedCombos();
        if (!unlocked.includes(target.key)) {
            unlocked.push(target.key);
            saveUnlockedCombos(unlocked);
        }

        const partsUnlocked = getUnlockedParts();
        for (const slot of ['head', 'body', 'tail']) {
            const set = new Set(partsUnlocked[slot] || []);
            set.add(target.skin[slot]);
            partsUnlocked[slot] = Array.from(set);
        }
        saveUnlockedParts(partsUnlocked);

        resetCumulativeSkinScore();
        setFailedAttempts(0);

        newlyUnlocked.push(target);
        localStorage.removeItem(STORAGE_COMBO_TARGET_KEY);
        target = getOrCreateComboTarget(pose, bestRef);
    }

    return { newlyUnlocked, currentTarget: target };
}

const STORAGE_COMBO_ATTEMPTS_KEY = 'comboTargetFailedAttempts_v1';

function setFailedAttempts(count) {
    localStorage.setItem(STORAGE_COMBO_ATTEMPTS_KEY, String(Math.max(0, count)));
}

const SLOT_LAYOUT_PREVIEW = {
        tail: { x: 0.14, y: 0.36, wScale: 0.36, hScale: 0.45 },
        body: { x: -0.065,  y: 0.027, wScale: 0.6, hScale: 0.8 },
        head: { x: -0.09, y: -0.215, wScale: 0.45, hScale: 0.40 }
};

export function renderComboPreviewCanvas(
    canvas,
    skinIds = DEFAULT_SKIN,
    pose = 'attached',
    defaultImgSrc = 'assets/catPreview.webp'
) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cw = canvas.width;
    const ch = canvas.height;
    ctx.clearRect(0, 0, cw, ch);

    if (isDefaultSkin(skinIds)) {
        if (!defaultImgSrc) return;
        const img = loadImage(defaultImgSrc);
        const drawDefault = () => {
            ctx.clearRect(0, 0, cw, ch);
            const maxDim = Math.min(cw, ch) * 0.9;
            const natW = img.naturalWidth || maxDim;
            const natH = img.naturalHeight || maxDim;
            const ratio = natW / natH;

            let drawW = maxDim;
            let drawH = maxDim;

            if (ratio > 1) {
                drawH = maxDim / ratio;
            } else if (ratio < 1) {
                drawW = maxDim * ratio + 10;
            }

            ctx.drawImage(img, (cw - drawW) / 2, (ch - drawH) - 5, drawW, drawH);
        };

        if (img.complete && img.naturalHeight !== 0) {
            drawDefault();
        } else {
            img.addEventListener('load', drawDefault, { once: true });
        }
        return;
    }

if (skinIds?.src) {
    const img = loadImage(skinIds.src);
    const drawFull = () => {
        ctx.clearRect(0, 0, cw, ch);
        const maxDim = Math.min(cw, ch) * 0.85;
        const natW = img.naturalWidth || maxDim;
        const natH = img.naturalHeight || maxDim;
        const ratio = natW / natH;

        let drawW = maxDim;
            let drawH = maxDim;

            if (ratio > 1) {
                drawH = maxDim / ratio;
            } else if (ratio < 1) {
                drawW = maxDim * ratio + 10;
            }

        ctx.drawImage(img, (cw - drawW) / 2, (ch - drawH) / 2, drawW, drawH);
    };
    if (img.complete && img.naturalHeight !== 0) {
        drawFull();
    } else {
        img.addEventListener('load', drawFull, { once: true });
    }
    return;
}

    if (!isInitialized) return;

    const drawOrder = ['body', 'tail', 'head'];
    const poseLayout = SLOT_LAYOUT_PREVIEW;

    for (const slot of drawOrder) {
        const part = getPartById(slot, skinIds[slot], pose);
        if (!part || !part.src) continue;

        const img = loadImage(part.src);
        const drawPart = () => {
            const baseLayout = poseLayout[slot] || { x: 0, y: 0, wScale: 1, hScale: 1 };
            const offsetX = cw * 0.5 + (part.offsetX ?? baseLayout.x) * cw;
            const offsetY = ch * 0.45 + (part.offsetY ?? baseLayout.y) * ch;
            const partW = cw * (part.wScale ?? part.scale ?? baseLayout.wScale);
            const partH = ch * (part.hScale ?? part.scale ?? baseLayout.hScale);

            ctx.save();
            ctx.filter = part.filter && part.filter !== 'none' ? part.filter : 'none';
            ctx.drawImage(img, offsetX - partW / 2, offsetY - partH / 2, partW, partH);
            ctx.restore();
        };

        if (img.complete && img.naturalHeight !== 0) {
            drawPart();
        } else {
            img.addEventListener('load', drawPart, { once: true });
        }
    }
}

export function getComboRarityInfo(skinIds = DEFAULT_SKIN, pose = 'attached') {
    const allCombos = buildAllCombinations(pose);
    if (allCombos.length === 0) {
        return { prob: 0, cbrtProb: 0, rarity: 1, tier: 'Common', color: '#64748b' };
    }

    const key = getComboKey(skinIds.head, skinIds.body, skinIds.tail);
    const found = allCombos.find(c => c.key === key);

    const prob = found ? found.prob : 0.0001;
    const cbrtProb = Math.cbrt(prob);
    const rarity = cbrtProb > 0 ? 1 / cbrtProb : Infinity;

    let tier = 'Common';
    let color = '#64748b';
    if (cbrtProb <= 0.125) {
        tier = 'Mythic';
        color = '#d97706';
    } else if (cbrtProb > 0.125 && cbrtProb < 0.2) {
        tier = 'Super Rare';
        color = '#7c3aed';
    } else if (cbrtProb >= 0.2 && cbrtProb <= 0.3) {
        tier = 'Rare';
        color = '#0284c7';
    }

    return { prob, cbrtProb, rarity, tier, color };
}

export function canClaimComboTarget(_currentScore = 0, bestScore = 0, pose = 'attached') {
    const cumulativeScore = getCumulativeSkinScore();
    const target = getOrCreateComboTarget(pose, bestScore);
    if (!target) {
        return { canClaim: false, target: null, bestAvailableScore: cumulativeScore };
    }

    const req = Number(target.requiredScore);
    return {
        canClaim: Number.isFinite(req) && cumulativeScore >= req,
        target,
        bestAvailableScore: cumulativeScore
    };
}

export function claimComboTarget(_currentScore = 0, bestScore = 0, pose = 'attached') {
    const cumulativeScore = getCumulativeSkinScore();
    const { canClaim, target, bestAvailableScore } = canClaimComboTarget(cumulativeScore, bestScore, pose);
    if (!canClaim || !target) {
        return { unlocked: false, target, bestAvailableScore };
    }

    const unlocked = new Set(getUnlockedCombos());
    unlocked.add(target.key);
    saveUnlockedCombos([...unlocked]);

    resetCumulativeSkinScore();
    localStorage.removeItem(STORAGE_COMBO_TARGET_KEY);

    const nextTarget = getOrCreateComboTarget(pose, bestScore);
    return {
        unlocked: true,
        unlockedCombo: target,
        nextTarget,
        bestAvailableScore
    };
}

const STORAGE_CUMULATIVE_SCORE_KEY = 'cumulativeSkinScore_v1';

export function getCumulativeSkinScore() {
    const val = Number(localStorage.getItem(STORAGE_CUMULATIVE_SCORE_KEY));
    return Number.isFinite(val) && val > 0 ? Math.floor(val) : 0;
}

export function addCumulativeSkinScore(points) {
    const safePoints = Math.max(0, Math.floor(Number(points) || 0));
    const nextTotal = getCumulativeSkinScore() + safePoints;
    localStorage.setItem(STORAGE_CUMULATIVE_SCORE_KEY, String(nextTotal));
    return nextTotal;
}

export function resetCumulativeSkinScore() {
    localStorage.setItem(STORAGE_CUMULATIVE_SCORE_KEY, '0');
    return 0;
}

const STORAGE_FULL_SKINS_KEY = 'unlockedFullSkins_v1';

export function unlockFullSkin(fullSkin) {
    if (!fullSkin || !fullSkin.id || !fullSkin.src) return null;
    try {
        const raw = JSON.parse(localStorage.getItem(STORAGE_FULL_SKINS_KEY) || '[]');
        const list = Array.isArray(raw) ? raw : [];
        if (!list.some(item => item.id === fullSkin.id)) {
            list.push(fullSkin);
            localStorage.setItem(STORAGE_FULL_SKINS_KEY, JSON.stringify(list));
        }
        return fullSkin;
    } catch (_) {
        return fullSkin;
    }
}

export function getUnlockedFullSkins() {
    try {
        const raw = JSON.parse(localStorage.getItem(STORAGE_FULL_SKINS_KEY) || '[]');
        return Array.isArray(raw) ? raw : [];
    } catch (_) {
        return [];
    }
}
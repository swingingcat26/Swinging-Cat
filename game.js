import { getPersonalRecord, registerWithEmail, loginWithEmail, signInAnonymously, getGlobalLeaderboard, recoverPassword, upgradeAnonymousAccount, signInWithGoogle } from './auth.js';
import { getAuth, onAuthStateChanged, signOut, deleteUser } from "https://www.gstatic.com/firebasejs/12.16.0/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, updateDoc, onSnapshot, deleteDoc, serverTimestamp, deleteField } from "https://www.gstatic.com/firebasejs/12.16.0/firebase-firestore.js";
import { initMultiplayer, deleteRoom, leaveRoomCleanup } from './multiplayer.js';
import { logEvent } from "./firebase-init.js";
import {
    initSkins,
    getEquippedSkin,
    saveEquippedSkin,
    getOrCreateComboTarget,
    getUnlockedCombos,
    getComboRarityInfo,
    drawComposedCat,
    renderComboPreviewCanvas,
    isDefaultSkin,
    resetToDefaultSkin,
    getSkinParts,
    getPartById,
    DEFAULT_SKIN,
    canClaimComboTarget,
    claimComboTarget,
    getCumulativeSkinScore,
    addCumulativeSkinScore,
    unlockFullSkin,
    getUnlockedFullSkins
} from './skins.js';

let equippedSkin = getEquippedSkin();
initSkins('./skins.json');

const auth = getAuth();
const authPopup = document.getElementById('authPopup');
const chooseAuth = document.getElementById('chooseAuth');
const db = getFirestore();
let lastClickTime = Date.now();

const savedEmail = window.localStorage.getItem('emailForSignIn');
if (savedEmail) {
    completeMagicLinkLogin(savedEmail);
}

const emailSaved = window.localStorage.getItem('emailForSignIn');
if (emailSaved && !window.location.href.includes('apiKey=')) {
    console.warn("Flag di login trovato senza parametri URL: pulizia forzata.");
    window.localStorage.removeItem('emailForSignIn');
}

onAuthStateChanged(auth, async (user) => {
    const isFirstVisit = !localStorage.getItem('app_initialized');
    if (isFirstVisit) {
        localStorage.setItem('app_initialized', 'true');
    };

    if (user) {
        authPopup.classList.add('hidden');
        authPopup.style.display = 'none';
        chooseAuth.style.zIndex = -20;

        const localKey = `highScore2_guest`;
        const dbRecord = await getPersonalRecord(user.uid);
        const localRecord = parseInt(localStorage.getItem(localKey)) || 0;

        highScore = Math.max(dbRecord, localRecord);
        localStorage.setItem(localKey, highScore);

        if (localRecord > dbRecord && auth.currentUser && !auth.currentUser.isAnonymous) {
        const userRef = doc(db, "users", user.uid);
            try {
                await setDoc(userRef, {
                    score: highScore,
                    lastUpdateAt: serverTimestamp()
                }, { merge: true });
            } catch (error) {
                console.error("Errore durante la sincronizzazione iniziale dell'utente:", error.message);
            }
        }

        localStorage.removeItem('not_logged');    
        const lastLoggedUid = localStorage.getItem('last_logged_uid');
        if (lastLoggedUid !== user.uid ) {
            localStorage.setItem('last_logged_uid', user.uid);
            if (!isFirstVisit) location.reload();
        };
             
    } else {
        localStorage.removeItem('last_logged_uid');

        const notLogged = localStorage.getItem('not_logged');

         if (!notLogged) {
            localStorage.setItem('not_logged', true);
            if (!isFirstVisit) location.reload();
        };
        
        chooseAuth.style.zIndex = -20;
        
        const localKey = 'highScore2_guest';
        const currentLocal = parseInt(localStorage.getItem(localKey)) || 0;

        highScore = Math.max(score, currentLocal, highScore);
        localStorage.setItem(localKey, highScore);
    }
});

// ====== GESTIONE UI E STATO DI GIOCO ======
const mainMenu = document.getElementById('mainMenu');
const gameContainer = document.getElementById('gameContainer');
const buttonGame2 = document.getElementById('buttonGame2');
const pauseButton = document.getElementById('pauseButton');
const resumeButton = document.getElementById('resumeButton');
const soundOn = document.getElementById('soundOn');
const soundOff = document.getElementById('soundOff');
const exitButton = document.getElementById('exitButton');
const tutorialButton = document.getElementById('tutorialButton');
const tutorialPanel = document.getElementById('tutorialPanel');
const gameOverPanel = document.getElementById('gameOverPanel');
const finalScoreText = document.getElementById('finalScore');
const scoreLabel = document.getElementById('scoreLabel');
const emailBtn = document.getElementById('emailBtn');
const googleBtn = document.getElementById('googleBtn');
const backBtn = document.getElementById('backBtn');
const ranking2 = document.getElementById('ranking2');
const shareBtn = document.getElementById('shareBtn');
const uiElements = {
    mainMenu: document.getElementById('mainMenu'),
    multiplayerBtn: document.getElementById('multiplayerBtn'),
    multiplayerLobby: document.getElementById('multiplayerLobby'),
    backToMenuBtn: document.getElementById('backToMenuBtn'),
    backToLobbyBtn: document.getElementById('backToLobbyBtn'),
    createRoomBtn: document.getElementById('createRoomBtn'),
    roomCodeInput: document.getElementById('roomCodeInput'),
    joinRoomBtn: document.getElementById('joinRoomBtn'),
    roomWaitingScreen: document.getElementById('roomWaitingScreen'),
    displayRoomCode: document.getElementById('displayRoomCode'),
    playersList: document.getElementById('playersList'),
    readyBtn: document.getElementById('readyBtn'),
    startGameBtn: document.getElementById('startGameBtn')
};

const leaderboardPopup = document.getElementById('leaderboardPopup');
const leaderboardContent = document.getElementById('leaderboardContent');
const closeLeaderboardBtn = document.getElementById('closeLeaderboardBtn');
const closeAuthBtn = document.getElementById('closeAuthBtn');
const settingsPanel = document.getElementById('settingsPanel');
const settingsBtn = document.getElementById('settingsBtn');
const musicVolume = document.getElementById('musicVolume');
const sfxVolume = document.getElementById('sfxVolume');
const userEmailDisplay = document.getElementById('userEmailDisplay');

let isMatchOver = false;
let skyGradient;

closeLeaderboardBtn.addEventListener('click', () => {
    leaderboardPopup.classList.add('hidden');
});

closeAuthBtn.addEventListener('click', () => {
    chooseAuth.style.zIndex = -20;
});


ranking2.addEventListener('click', async () => {
   logEvent('RanksBtn', { status: 'clicked' });
  
    leaderboardPopup.style.zIndex = "10000";
    leaderboardContent.innerHTML = '<p style="text-align: center; color: #333;">Loading...</p>';
    leaderboardPopup.classList.remove('hidden');

    try {
        const { top10, myPos, totalUsers, myScore } = await getGlobalLeaderboard();

        if (!top10 || top10.length === 0 || highScore === 0) {
            leaderboardContent.innerHTML = '<p style="text-align: center; color: #333;">You have not played any games yet. Set your first highscore!</p>';
            return;
        }

        let htmlClassifica = '<ul style="list-style: none; padding: 0; margin: 0; color: #333;">';

        top10.forEach((score, index) => {
            let medal = (index === 0) ? '🥇 ' : (index === 1) ? '🥈 ' : (index === 2) ? '🥉 ' : '';
            htmlClassifica += `
                <li style="display: flex; justify-content: space-between; padding: 12px 6px; border-bottom: 1px solid #f1f5f9; font-weight: 600; letter-spacing: 0.5px;">
                    <span style="font-family: 'Fredoka', sans-serif;">${medal}${index + 1}. ${score.displayName || "Player"}</span>
                    <span style="color: #2575fc; font-family: 'Fredoka', sans-serif;">${score.score} pt</span>
                </li>`;
        });

        htmlClassifica += '</ul>';

        if (myPos) {
            let footerText = (myPos <= 250)
                ? `<label style="font-family: 'Fredoka', sans-serif; font-weight: 600;">Your position: ${myPos}°  <span style="font-weight: 600; color: #2575fc; margin-left: 10px; font-family: 'Fredoka', sans-serif;">${myScore} pt</span></label>`
                : `<label style="font-family: 'Fredoka', sans-serif; font-weight: 600;">You are better than ${(((totalUsers - myPos) / totalUsers) * 100).toFixed(1)}% of players</label>`;

            htmlClassifica += `
                <div style="padding: 16px auto; margin-top: 8px; font-weight: bold; text-align: center; background: white; border-radius: 12px; position: sticky; bottom: -4px;">
                    ${footerText}
                </div>`;
        };
                
        if (!auth.currentUser || auth.currentUser.isAnonymous) { 
            let ctaScore = `<label style="font-family: 'Fredoka', sans-serif; font-weight: 600; letter-spacing: 0.5px; font-size: 16px;">Your score: <span style="font-weight: 600; color: #2575fc; font-family: 'Fredoka', sans-serif;">${highScore} pt</span></label>`;
            const btnRanks = '<button id="btnLogin" style="background: black; color: white; font-family: \'Fredoka\', sans-serif; width: auto; height: auto; padding: 4px 8px; font-size: 18px; font-weight: 600;">Register</button>';
            
            htmlClassifica += `
            <div style="padding: 16px auto; margin-top: 8px; text-align: center; background: white; border-radius: 12px; position: sticky; bottom: -4px; display: flex; justify-content: center; flex-direction: column;">
                <label>${btnRanks} <span style="font-family: 'Fredoka', sans-serif; font-weight: 640; letter-spacing: 0.5px; font-size: 16px;">to join the ranks!</span></label>
                ${ctaScore}
            </div>`;
        };

        leaderboardContent.innerHTML = htmlClassifica;

        const btnLogin = document.getElementById('btnLogin');
        if (btnLogin) {
            btnLogin.addEventListener('click', async () => {
            await signOut(auth);
            leaderboardPopup.style.display = 'none';
            chooseAuth.style.zIndex = 99999;
            });
        };

        console.log("Total Users:", totalUsers);

    } catch (error) {
        console.error("Errore: ", error);
        leaderboardContent.innerHTML = '<p style="color: red; text-align: center;">Loading Error</p>';
    }
});

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

let w = window.innerWidth;
let h = window.innerHeight;
canvas.width = w;
canvas.height = h;

window.addEventListener('resize', () => {
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = w;
    canvas.height = h;
});

function createSkyGradient() {
    skyGradient = ctx.createLinearGradient(0, 0, 0, h);
    skyGradient.addColorStop(0, '#0392f1');
    skyGradient.addColorStop(1, '#ffffff');
}
createSkyGradient();

// ====== CONFIGURAZIONE ASSET ======
const images = {
    catAttached: new Image(),
    slippingCatAttached: new Image(),
    catFlying: new Image(),
    catFalling: new Image(),
    rope: new Image(),
    ropeSlippery: new Image(),
    ropeFragile: new Image()
};

images.catAttached.src = 'assets/cat_on_rope.webp';
images.slippingCatAttached.src = 'assets/cat_on_slippery_rope.webp';
images.catFlying.src = 'assets/flying_cat.webp';
images.catFalling.src = 'assets/falling_cat.webp';
images.rope.src = 'assets/rope.webp';
images.ropeSlippery.src = 'assets/slippery_rope.webp';
images.ropeFragile.src = 'assets/fragile_rope.webp';

const sounds = {
    swing: new Audio('assets/jump_cat_sound.opus'),
    falling: new Audio('assets/fall_cat_sound.opus'),
    bgm1: new Audio('assets/backsound_002.opus'),
    bgm2: new Audio('assets/backsound_002.opus'),
    pop: new Audio('assets/pop.opus'),
    break: new Audio('assets/fragile_rope_break.opus'),
    snap: new Audio('assets/fragile_rope_snap.opus'),
    slipSnap: new Audio('assets/slippery_rope_snap.opus')

};

sounds.swing.volume = 0.2;    
sounds.falling.volume = 0.4;    
sounds.bgm2.volume = 0.5;


let currentBgm = sounds.bgm1;
function setupAudioLoop() {
    sounds.bgm1.addEventListener('ended', () => {
        if (isMusicPlaying && gameState === 'PLAYING') {
            currentBgm = sounds.bgm2;
            currentBgm.play().catch(e => console.log("Audio play blocked"));
        }
    });
    sounds.bgm2.addEventListener('ended', () => {
        if (isMusicPlaying && gameState === 'PLAYING') {
            currentBgm = sounds.bgm1;
            currentBgm.play().catch(e => console.log("Audio play blocked"));
        }
    });
}
setupAudioLoop();

let isMusicPlaying = true;
let hasPlayedBefore = localStorage.getItem('hasPlayedBefore') === 'true';
let isFirstGameRun = !hasPlayedBefore;
let unlockedComboForGameOver = null;

// ====== LOGICA CORE DEL GIOCO ======
let gameState = 'NOT_STARTED'; // NOT_STARTED, PLAYING, PAUSED, GAME_OVER
let playerState = 'FLYING';    // ATTACHED, FLYING, STOPPED
let isCatFalling = false;
let score = 0;
let highScore = parseInt(localStorage.getItem('highScore2_guest')) || 0;
let frame = 0;
let graceFramesAfterReset = 0;
let showTutorialPanel = false;

const isMobile = 'ontouchstart' in window || navigator.maxTouchPoints > 1 || window.innerWidth <= 768;
let playerX = 150;
let playerY = 100;
const playerWidth = 60;
const playerHeight = 100;
let velocityX = 0;
let velocityY = 0;
const gravity = isMobile ? 0.7 : 0.8;
let cameraOffsetX = 0;

let anchorX = 0;
let anchorY = 0;
let breakWorldX = 0;
let breakTextTimer = 0; 
let attachedRope = null;
let ropeLength = 500;
let angle = Math.PI / 4;
let angularVelocity = 0.0;
let isSlipping = false;
let lastScoredRopeX = 0;
let ropes = [];

function checkPrivacy() {
    const privacyCheck = document.getElementById('privacyCheck');
    if (!privacyCheck.checked) {
        alert("You must accept the privacy policy to continue.");
        return false;
    }
    return true;
}

function startMusic() {

    console.log("Stato della traccia bgm1:", {
        src: currentBgm.src,
        readyState: currentBgm.readyState, 
        error: currentBgm.error ? currentBgm.error.code : "Nessun errore",
        paused: currentBgm.paused
    });

    currentBgm.currentTime = 0;

    const playPromise = currentBgm.play();

    if (playPromise !== undefined) {
        playPromise.then(_ => {
        }).catch(error => {
            console.error("Autoplay bloccato. Attendere interazione utente.", error);
        });
    }
}
function pauseMusic() { currentBgm.pause(); }
function resumeMusic() {
    if (isMusicPlaying && gameState === 'PLAYING') {
        currentBgm.play().catch(e => { });
        soundOn.classList.remove('hidden');
        soundOff.classList.add('hidden');
    } else {
        soundOn.classList.add('hidden');
        soundOff.classList.remove('hidden');
    }
}
function stopAndReleaseMusic() {
    sounds.bgm1.pause(); sounds.bgm1.currentTime = 0;
    sounds.bgm2.pause(); sounds.bgm2.currentTime = 0;
    currentBgm = sounds.bgm1;
}
function playSound(sound) {
    if (isMusicPlaying) {
        sound.currentTime = 0;
        sound.play().catch(e => { });
    }
}

const cookieDiv = document.getElementById('cookiePrivacyLinks');

buttonGame2.addEventListener('click', () => {
    sounds.bgm1.play().catch(e => { });
    sounds.bgm1.pause();
    sounds.bgm1.currentTime = 0;

    sounds.bgm2.play().catch(e => { });
    sounds.bgm2.pause();
    sounds.bgm2.currentTime = 0;

    mainMenu.classList.add('hidden');
    settingsPanel.classList.add('hidden');
    settingsBtn.classList.add('hidden');
    gameContainer.classList.remove('hidden');
    cookieDiv.classList.add('hide-ui');
    tutorialButton.classList.remove('hidden');
    authPopup.style.display = 'none';
    chooseAuth.style.zIndex = -20;
    isMusicPlaying = true;

    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = w;
    canvas.height = h;

    isFirstGameRun = !hasPlayedBefore;
unlockedComboForGameOver = null;

    if (!hasPlayedBefore) {
        showTutorialPanel = true;
        tutorialPanel.classList.remove('hidden');
        gameState = 'PAUSED';
    } else {
        resetGame();
        gameState = 'PLAYING';
        startMusic();
    }

    logEvent('level_start', {
        level_name: 'Singleplayer_Mode'
    });
    requestAnimationFrame(gameLoop);
});

exitButton.addEventListener('click', async (e) => {
    e.stopPropagation();
    const roomIdToLeave = currentRoomId;
    if (unsubscribeGameSession) {
        unsubscribeGameSession();
        unsubscribeGameSession = null;
    }
    leaveRoomCleanup(); 
     currentRoomId = null;
    if (roomIdToLeave && auth.currentUser) {
        const roomRef = doc(db, "rooms", roomIdToLeave);
        try {
            const roomSnap = await getDoc(roomRef);
            if (roomSnap.exists()) {
                const roomData = roomSnap.data();
                if (roomData.creator === auth.currentUser.uid) {
                    await deleteRoom(roomIdToLeave);
                    localStorage.removeItem('lastCreatedRoom');
                } else {
                    await updateDoc(roomRef, {
                        [`players.${auth.currentUser.uid}`]: deleteField()
                    });
                }
            }
        } catch (err) {
            console.log("Errore durante l'uscita dalla stanza:", err);
        }
    }

    isMatchOver = false;
    isGameRunning = false;
    const scoreboard = document.getElementById('liveScoreboard');
    const returnLobbyBtn = document.getElementById('returnLobbyBtn');
    gameContainer.classList.add('hidden');
    mainMenu.classList.remove('hidden');
    cookieDiv.classList.remove('hide-ui');
    settingsBtn.classList.remove('hidden');
    returnLobbyBtn.classList.add('hidden');
    scoreboard.classList.add('hidden');
    scoreboard.classList.remove('center-zoomed');
    stopGameLoop();
    stopAndReleaseMusic();
    gameState = 'NOT_STARTED';
});

pauseButton.addEventListener('click', (e) => {
    e.stopPropagation();
    if (gameState === 'PLAYING') {
        gameState = 'PAUSED';
        pauseMusic();
        pauseButton.classList.add('hidden');
        resumeButton.classList.remove('hidden');
    }
});

resumeButton.addEventListener('click', (e) => {
    e.stopPropagation();
    if (showTutorialPanel) {
        closeTutorialAndResume();
    } else {
        gameState = 'PLAYING';
        resumeMusic();
    }
    resumeButton.classList.add('hidden');
    pauseButton.classList.remove('hidden');
});

soundOn.addEventListener('click', (e) => {
    e.stopPropagation();
    soundOn.classList.add('hidden');
    soundOff.classList.remove('hidden');
    isMusicPlaying = false;
    pauseMusic();
});

soundOff.addEventListener('click', (e) => {
    e.stopPropagation();
    soundOff.classList.add('hidden');
    soundOn.classList.remove('hidden');
    isMusicPlaying = true;
    resumeMusic();
});

tutorialButton.addEventListener('click', (e) => {
    e.stopPropagation();
    if (gameState === 'PLAYING' || gameState === 'PAUSED') {
        gameState = 'PAUSED';
        pauseMusic();
        showTutorialPanel = true;
        tutorialPanel.classList.remove('hidden');
        pauseButton.classList.add('hidden');
        resumeButton.classList.remove('hidden');
    }
});


document.getElementById('magicLinkBtn').addEventListener('click', async (e) => {
    const form = e.target.closest('form');
    
    if (form && !form.checkValidity()) {
        form.reportValidity();
        return; 
    }
    e.preventDefault();

    const email = document.getElementById('emailInput').value;
    const password = document.getElementById('passwordInput').value;
    const displayName = document.getElementById('nameInput').value

    if (auth.currentUser) {
        await signOut(auth);
    }


    try {
        await loginWithEmail(email, password);
        logEvent('login', { method: 'email' });
        alert("Welcome Back!");
    } catch (error) {
        if (error.code === 'auth/user-not-found' || error.code === 'auth/invalid-credential') {
            try {
                await registerWithEmail(email, password, displayName);
                logEvent('sign_up', { method: 'email' });
                alert("Account created!");
            } catch (regError) {
                alert("Error: " + regError.message);
            }
        }
    }
});

document.getElementById('guestBtn').addEventListener('click', async () => {
    if (!checkPrivacy()) return;
    try {
        await signInAnonymously(auth);
        logEvent('login', { method: 'anonymous' });

        localStorage.setItem('playingAsGuest', 'true');
       chooseAuth.style.zIndex = -20;

        alert("You're playing in guest mode. Your games will only be saved locally.");
    } catch (error) {
        alert("Error: " + error.message);
    }
});

emailBtn.addEventListener('click', async (e) => {
     const form = e.target.closest('form');
    
    if (form && !form.checkValidity()) {
        form.reportValidity();
        return; 
    }
    e.preventDefault();
    if (!checkPrivacy()) return;
    const isOver18 = document.getElementById('ageCheck').checked;

    if (!isOver18) {
        try {
            await signInAnonymously(auth);
            alert("You are not at least 18 years old and cannot register, so your account has been switched to a guest account and your scores will only be saved locally.");
            chooseAuth.style.zIndex = -20;
        } catch (error) {
            alert("Error: " + error.message);
        }
        return; 
    }
    chooseAuth.style.zIndex = -20;

    authPopup.classList.remove('hidden');
    authPopup.style.display = 'flex';
    authPopup.style.zIndex = '100000';

});

googleBtn.addEventListener('click', async (e) => {
     const form = e.target.closest('form');
    
    if (form && !form.checkValidity()) {
        form.reportValidity();
        return;
    }
    e.preventDefault();
    if (!checkPrivacy()) return;
    const displayName = document.getElementById('nameInput').value;
    const isOver18 = document.getElementById('ageCheck').checked;

    if (!isOver18) {
        try {
            await signInAnonymously(auth);
            alert("You are not at least 18 years old and cannot register, so your account has been switched to a guest account and your scores will only be saved locally.");
            chooseAuth.style.zIndex = -20;
        } catch (error) {
            alert("Error: " + error.message);
        }
        return; 
    }

    signInWithGoogle(displayName);
    logEvent('sign_up', { method: 'google' });
   chooseAuth.style.zIndex = -20;

});

backBtn.addEventListener('click', () => {
    authPopup.classList.add('hidden');
    authPopup.style.display = 'none';
    chooseAuth.style.zIndex = 99999;
});

document.getElementById('joinRoomBtn').addEventListener('click', () => {
    const code = document.getElementById('roomCodeInput').value;
    joinGame(code);
});

document.getElementById('returnLobbyBtn').addEventListener('click', async () => {
    if (!currentRoomId || !auth.currentUser) return;

    document.getElementById('liveScoreboard').classList.add('hidden');

    isGameRunning = false;
    isMatchOver = false;

    stopGameLoop()

    const roomRef = doc(db, "rooms", currentRoomId);

    await updateDoc(roomRef, {
        [`players.${auth.currentUser.uid}.isGameOver`]: false,
        [`players.${auth.currentUser.uid}.ready`]: false, 
        [`players.${auth.currentUser.uid}.score`]: 0,
        status: 'WAITING' 
    });

    document.getElementById('liveScoreboard').classList.remove('center-zoomed');
    document.getElementById('liveScoreboard').classList.add('hidden');
    document.getElementById('returnLobbyBtn').classList.add('hidden');
    document.getElementById('gameContainer').classList.add('hidden');
    document.getElementById('roomWaitingScreen').classList.remove('hidden');
    cookieDiv.classList.remove('hide-ui');
    settingsBtn.classList.remove('hidden');

    const readyBtn = document.getElementById('readyBtn');
    readyBtn.innerText = "Not ready";
    readyBtn.style.backgroundColor = "#e74c3c";

    gameState = 'NOT_STARTED';
});

settingsBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const upgradeBtn = document.getElementById('btnUpgradeAccount');
    const user = auth.currentUser;
    if (user && !user.isAnonymous) {
        userEmailDisplay.innerText = "Account: " + user.email;
        btnDeleteAccount.classList.remove('hidden');
        upgradeBtn.classList.add('hidden');
        btnLogoutSettings.classList.remove('hidden');
        btnLogoutSettings.textContent = 'Log Out'; 
        btnLogoutSettings.style.color = ''; 
        btnLogoutSettings.style.background = '';
    } else if (user && user.isAnonymous) {
        userEmailDisplay.innerText = "Account: Player_ " + auth.currentUser.uid.substring(0, 4);
        btnDeleteAccount.classList.remove('hidden');
        upgradeBtn.classList.remove('hidden');
        btnLogoutSettings.classList.add('hidden');
    } else {
        const btnLogoutSettings = document.getElementById('btnLogoutSettings');
        userEmailDisplay.innerText = "Not logged in";
        upgradeBtn.classList.add('hidden');
        btnDeleteAccount.classList.add('hidden');
        btnLogoutSettings.classList.remove('hidden');
        btnLogoutSettings.textContent ='Log In';
        btnLogoutSettings.style.color ='white';
        btnLogoutSettings.style.background='black';
    }

    settingsPanel.classList.toggle('hidden');
});

document.getElementById('btnUpgradeAccount').addEventListener('click', async () => {
    const isOver18 = confirm("To convert your guest account to a registered account and save your highscores in the cloud, you must be at least 18 years old. By clicking 'OK', you confirm that you are of legal age.");
    
    if (!isOver18) {
        alert("Registration is restricted to adults only.");
        return; 
    }

    const email = prompt("Enter your email:");
    const password = prompt("Enter your password:");
    const name = prompt("Choose a nickname:");

    if (email && password && name) {
        try {
            await upgradeAnonymousAccount(email, password, name);
            alert("Account registered successfully!"); 
        } catch (error) {
            alert("Error: " + error.message);
        }
    }
});

musicVolume.addEventListener('input', (e) => {
    sounds.bgm1.volume = e.target.value;
    sounds.bgm2.volume = e.target.value;
});

sfxVolume.addEventListener('input', (e) => {
    sounds.swing.volume = e.target.value;
    sounds.falling.volume = e.target.value;
});

document.getElementById('btnLogoutSettings').addEventListener('click', async () => {
    await signOut(auth);
    settingsPanel.classList.add('hidden');
    chooseAuth.style.zIndex = 99999;
});


document.getElementById('btnDeleteAccount').addEventListener('click', async () => {
    const auth = getAuth();
    const user = auth.currentUser;

    if (!user) return;

    const confirmDelete = confirm("Are you sure? This action will permanently delete your account and all your scores. This is irreversible.");

    if (confirmDelete) {
        try {
            const db = getFirestore();
            await deleteDoc(doc(db, "users", user.uid));
            await deleteUser(user);
             localStorage.removeItem('playingAsGuest');
              localStorage.removeItem('highScore2_guest');
            alert("Account deleted successfully!");
            logEvent('delete', { account: 'deleted' });
        } catch (error) {
            console.error("Errore durante l'eliminazione:", error);
            if (error.code === 'auth/requires-recent-login') {
                alert("For security reasons, please log in again before deleting your account.");
                await signOut(auth);
                settingsPanel.classList.add('hidden');
                document.getElementById('authPopup').style.display = 'flex';
            } else {
                alert("Error: " + error.message);
            }
        }
    }
});

document.getElementById('forgotPasswordBtn').addEventListener('click', async () => {
    const email = document.getElementById('emailInput').value;

    if (!email) {
        alert("Please enter your email address above to proceed with the password recovery.");
        return;
    }

    try {
        await recoverPassword(email);
        alert("Password recovery email sent! Please check your inbox (and spam folder).");
    } catch (error) {
        console.error("Error recovering password:", error);
        alert("Error: " + error.message);
    }
});

shareBtn.addEventListener('click', async () => {
            if (navigator.share) {
                try {
                    await navigator.share({
                        title: 'SwingingCat',
                        text: `My Best Score is ${score}! Can you beat me?`,
                        url: 'https://swingingcat26.github.io/Swinging-Cat'
                    });
                    logEvent('share', { status: 'shared' });
                } catch (error) {
                    console.error('Errore durante la condivisione:', error);
                }
            } else {
                alert('The sharing function is not supported by this browser.');
            }
        });

initMultiplayer(uiElements);

let isGameRunning = false;
let unsubscribeGameSession = null;

window.startMultiplayerSession = async function (roomId) {
    const roomRef = doc(db, "rooms", roomId);

    if (isGameRunning) return; 
    isGameRunning = true;

    currentRoomId = roomId;
    isMatchOver = false;

    const gameContainer = document.getElementById('gameContainer');
    const mainMenu = document.getElementById('mainMenu');
    const roomWaitingScreen = document.getElementById('roomWaitingScreen');

    pauseButton.classList.add('hidden');
    resumeButton.classList.add('hidden');
    tutorialButton.classList.add('hidden');
    mainMenu.classList.add('hidden');
    settingsBtn.classList.add('hidden');
    settingsPanel.classList.add('hidden');
    roomWaitingScreen.classList.add('hidden');
    gameContainer.classList.remove('hidden'); 
    cookieDiv.classList.add('hide-ui');

    resetGame();
    gameState = 'PLAYING';
    startMusic();
    requestAnimationFrame(gameLoop);

    document.getElementById('liveScoreboard').classList.remove('hidden');

    onSnapshot(roomRef, (docSnap) => {
        if (currentRoomId !== roomId) return;
        if (docSnap.exists()) {
            const data = docSnap.data();
            if (!data.players || !data.players[auth.currentUser.uid]) {
                return; 
            }
            if (data.players) {
                if (isMatchOver && !document.getElementById('returnLobbyBtn').classList.contains('hidden')) {
                    return;
                }
                updateScoreboardUI(data.players, isMatchOver);

                const playersArray = Object.values(data.players);
                const allDead = playersArray.length > 0 && playersArray.every(p => p.isGameOver === true);

                if (allDead && !isMatchOver) {
                    isMatchOver = true;
                    gameState = 'GAME_OVER';
                    updateScoreboardUI(data.players, isMatchOver);
                    stopGameLoop();

                    const scoreboard = document.getElementById('liveScoreboard');
                    scoreboard.classList.remove('hidden'); 
                    scoreboard.classList.add('center-zoomed'); 
                    document.getElementById('returnLobbyBtn').classList.remove('hidden');

                    stopAndReleaseMusic();
                }
            }
        }
    });
};


function closeTutorialAndResume() {
    showTutorialPanel = false;
    tutorialPanel.classList.add('hidden');
    resumeButton.classList.add('hidden');
    pauseButton.classList.remove('hidden');

    resetGame();
    gameState = 'PLAYING';
    startMusic();
}

function resetGame() {
    playerState = 'FLYING';
    playerX = w / 4 - 50;
    playerY = 150;
    velocityX = 6;
    velocityY = 0;
    angularVelocity = 0;
    angle = -Math.PI / 4;
    cameraOffsetX = 0;

    ropes = [];
    score = 0;
    frame = 0;
    lastScoredRopeX = 0;
    graceFramesAfterReset = 5;
    isCatFalling = false;

    ropes.push({ x: w / 4, y: 0, length: h * 0.6, isFragile: false, isSlippery: false, isBroken: false });

    gameOverPanel.classList.add('hidden');
    gameOverPanel.style.display = 'none';
    if (currentRoomId) {
        pauseButton.classList.add('hidden');
        resumeButton.classList.add('hidden');
    } else {
        pauseButton.classList.remove('hidden');
        resumeButton.classList.add('hidden');
    }
    soundOn.classList.remove('hidden');
    soundOff.classList.add('hidden');
}

let ropeTypePool = [];

function refillRopePool() {
   ropeTypePool = [
        ...Array(24).fill('slippery'), // 24%
        ...Array(20).fill('fragile'),  // 20%
        ...Array(56).fill('normal')    // 56%
    ];

    // Algoritmo di Fisher-Yates 
    for (let i = ropeTypePool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [ropeTypePool[i], ropeTypePool[j]] = [ropeTypePool[j], ropeTypePool[i]];
    }
}

function generateRopes() {
    if (graceFramesAfterReset > 0) {
        graceFramesAfterReset--;
        return;
    }

    const rightEdge = cameraOffsetX + w;
    const lastRopeX = ropes.length > 0 ? ropes[ropes.length - 1].x : w / 4;

    if (lastRopeX < rightEdge + 600) {
        const newRopeX = lastRopeX + 260;

        if (ropeTypePool.length === 0) {
            refillRopePool();
        }

        const ropeType = ropeTypePool.pop();
        let fragile = (ropeType === 'fragile');
        let slippery = (ropeType === 'slippery');

        ropes.push({
            x: newRopeX,
            y: 0,
            length: h * 0.6,
            isFragile: fragile,
            isSlippery: slippery,
            isBroken: false
        });
    }

    if (ropes.length > 15) {
        ropes = ropes.filter(r => r.x >= cameraOffsetX - 300);
    }
}

function checkRopeCollision() {
    if (gameState !== 'PLAYING') return false;
    if (frame < 5) return false;

    for (let rope of ropes) {
        if (rope.isBroken) continue;

        const isHorizontallyAligned = playerX > (rope.x - 45) && playerX < (rope.x + 45);
        const isVerticallyAligned = playerY > rope.y && playerY < (rope.y + rope.length + 30);
        const isFalling = velocityY > 0;

        if (isHorizontallyAligned && isVerticallyAligned && isFalling) {
            if (rope.x > lastScoredRopeX) {
                score++;
                lastScoredRopeX = rope.x;
                sendMyScore(score);
            }

            playerState = 'ATTACHED';
            isCatFalling = false;
            attachedRope = rope;
            anchorX = rope.x;
            anchorY = rope.y;
            ropeLength = playerY - anchorY; 

            angle = Math.atan2(playerX - anchorX, playerY - anchorY);
            angularVelocity = velocityX / ropeLength; 
            return true;
        }
    }
    return false;
}

let fallingSoundPlayed = false;

function playSoundSegment(sound, startSec = 0, endSec = null, rate = 1) {
    const audioEl = sound?.audio || sound;
    if (!audioEl || typeof audioEl.play !== 'function') return;

    audioEl.pause();
    if (typeof audioEl.playbackRate === 'number') {
        audioEl.playbackRate = rate;
    }

    const applyStartTime = () => {
        audioEl.currentTime = startSec;
        audioEl.play().catch(() => {});
    };

    if (audioEl.readyState >= 1) {
        applyStartTime();
    } else {
        audioEl.addEventListener('loadedmetadata', applyStartTime, { once: true });
    }

    if (endSec !== null) {
        const onTimeUpdate = () => {
            if (audioEl.currentTime >= endSec) {
                audioEl.pause();
                audioEl.currentTime = startSec;
                audioEl.removeEventListener('timeupdate', onTimeUpdate);
            }
        };
        audioEl.addEventListener('timeupdate', onTimeUpdate);
    }
}

function updateGameLogic() {
    if (gameState !== 'PLAYING') return;

    frame++;

    if (playerState === 'ATTACHED') {
        const g = isMobile ? 0.5 : 0.6; 
        const damping = 0.998; 

        const acceleration = (-g / ropeLength) * Math.sin(angle);
        angularVelocity += acceleration;
        angularVelocity *= damping;
        angle += angularVelocity;
        playerX = anchorX + (ropeLength * Math.sin(angle));
        playerY = anchorY + (ropeLength * Math.cos(angle));

        if (attachedRope && attachedRope.isFragile && Math.abs(angle) > 0.3) {
            const fallingRope = document.getElementById('brokenRope');
            playSound(sounds.break);
            attachedRope.isBroken = true;
            playerState = 'STOPPED';

            breakWorldX = anchorX;
            breakTextTimer = 30; 
           
            fallingRope.style.position = 'absolute';
            fallingRope.style.left = (anchorX - cameraOffsetX - 100) + 'px';
            fallingRope.style.top = anchorY + 'px';

            fallingRope.classList.remove('fallingRope');
            void fallingRope.offsetWidth; 

            fallingRope.classList.remove('hidden');
            fallingRope.classList.add('fallingRope');

            fallingRope.addEventListener('animationend', () => {
            fallingRope.classList.remove('fallingRope');
            fallingRope.classList.add('hidden');
            }, { once: true });

            const tangentialVelocity = angularVelocity * ropeLength;
            velocityX = tangentialVelocity * Math.cos(angle);
            velocityY = -tangentialVelocity * Math.sin(angle);
        }

         if (attachedRope && attachedRope.isFragile) {
    if (!attachedRope.soundPlayed) {
        playSound(sounds.snap)
        attachedRope.soundPlayed = true;
    }
} else if (attachedRope) {
    attachedRope.soundPlayed = false;
}
        
        if (attachedRope && attachedRope.isSlippery) {
    if (!attachedRope.slipSoundPlayed) {
        playSound(sounds.slipSnap);
        attachedRope.slipSoundPlayed = true;
    }
} else if (attachedRope) {
    attachedRope.slipSoundPlayed = false;
}

        if (Math.abs(angularVelocity) < 0.001 && Math.abs(angle) < 0.03) {
            playerState = 'STOPPED';
        }

    } else if (playerState === 'STOPPED') {
        if (!isCatFalling) {
            isCatFalling = true;
        }
        velocityY += gravity;
        playerX += velocityX;
        playerY += velocityY;

    } else if (playerState === 'FLYING') {
        velocityY += gravity;
        velocityX *= 0.995;

        playerX += velocityX;
        playerY += velocityY;
        checkRopeCollision();
    }

     if (breakTextTimer > 0) {
        breakTextTimer--;
    }

    const targetX = playerX - (w * 0.33);

    if (targetX > cameraOffsetX) {
        cameraOffsetX += (targetX - cameraOffsetX) * 0.1;
    }

    generateRopes();

    if (playerState !== 'ATTACHED' && !fallingSoundPlayed && playerY > h/2 + playerHeight) {
    playSoundSegment(sounds.falling, 0.35, 0.87, 1.15);
    fallingSoundPlayed = true;
}

    if (playerY > h + playerHeight + 100) {
        
        if (gameState === 'GAME_OVER') return;

        gameState = 'GAME_OVER'; 

        fallingSoundPlayed = false;

        logEvent('level_end', {
        level_name: currentRoomId ? 'Multiplayer_Mode' : 'Singleplayer_Mode',
        score: score
    });

    stopAndReleaseMusic();

    const localKey = auth.currentUser ? `highScore2_${auth.currentUser.uid}` : 'highScore2_guest';
    const currentLocal = parseInt(localStorage.getItem(localKey)) || 0;
    const isNewBest = score > currentLocal;

    highScore = Math.max(score, currentLocal, highScore);
    localStorage.setItem(localKey, highScore);

    const FIRST_GAME_FULL_SKIN = {
        id: 'starter_full_skin',
        name: 'Starter Skin',
        src: 'assets/starterSkin.webp',
        tier: 'Special',
        color: '#0ea5e9'
    };
    
    addCumulativeSkinScore(score);
    const cumulativeTotal = getCumulativeSkinScore();
    const claimCheck = canClaimComboTarget(cumulativeTotal, highScore, 'attached');
    
    if (!hasPlayedBefore) {
        const grantedSkin = unlockFullSkin(FIRST_GAME_FULL_SKIN);
        equippedSkin = { fullSkinId: grantedSkin.id, ...grantedSkin };
        saveEquippedSkin(equippedSkin);
        showFirstGameSkinCongratulationPopup(grantedSkin);
    } else if (claimCheck.canClaim && claimCheck.target) {
        showFirstGameSkinCongratulationPopup(claimCheck.target);
    }

    finalScoreText.innerText = `${score}`;
    if (hasPlayedBefore && isNewBest) {
        scoreLabel.innerHTML = `Your <span style="background: linear-gradient(180deg, #ff5500 25%, #ff7500 50%, #ff5500 75%); background-clip: text; -webkit-background-clip: text; color: transparent; font-size: 28px; letter-spacing: 0; font-family: 'Fredoka', sans-serif; font-weight: 640;">Best</span> Score`;
        shareBtn.classList.remove('hidden');
    } else {
        scoreLabel.innerText = 'Your Score';
        shareBtn.classList.add('hidden');
    }
    gameOverPanel.classList.remove('hidden');
    gameOverPanel.style.display = 'flex';
        
    localStorage.setItem('hasPlayedBefore', 'true');
    hasPlayedBefore = true;

    if (auth.currentUser && !auth.currentUser.isAnonymous) {
        const userRef = doc(db, "users", auth.currentUser.uid);
    
    try {
        setDoc(userRef, {
            score: highScore,
            lastUpdateAt: serverTimestamp()
        }, { merge: true });
    } catch (error) {
        console.error("Firebase ha rifiutato il salvataggio a fine partita. Verifica le Security Rules:", error.message);
    };
}

        if (currentRoomId && auth.currentUser) {
            const roomRef = doc(db, "rooms", currentRoomId);
            updateDoc(roomRef, {
                [`players.${auth.currentUser.uid}.isGameOver`]: true
            });
        }
    }
}

function draw() {
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = skyGradient;
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.translate(-Math.floor(cameraOffsetX), 0);

    if (breakTextTimer > 0) {
    ctx.save();
    ctx.fillStyle = '#000092';
    ctx.font = '750 26px Impact';
    ctx.letterSpacing = '1px';
    ctx.textAlign = 'center';
    ctx.translate(breakWorldX, 150);
    ctx.rotate(-15 * Math.PI / 180);
    ctx.fillText("BREAK", 0, 0);
    ctx.restore();
}

    for (let rope of ropes) {
        if (rope.isBroken) continue;

        if (rope === attachedRope && playerState === 'ATTACHED') {
            ctx.strokeStyle = attachedRope.isSlippery ? '#3a8a5c' : '#0000a5';
            ctx.lineWidth = 12;
            ctx.beginPath();
            ctx.moveTo(anchorX, anchorY);
            ctx.lineTo(playerX, playerY);
            ctx.stroke();
        } else {
            let currentRopeImg = rope.isSlippery ? images.ropeSlippery : (rope.isFragile ? images.ropeFragile : images.rope);
            const wRope = 80;
            const hRope = rope.length - 20;
            const drawX = rope.x - (wRope / 2);

            if (currentRopeImg.complete && currentRopeImg.naturalHeight !== 0) {
                ctx.drawImage(currentRopeImg, drawX, rope.y, wRope, hRope);
            } else {
                ctx.strokeStyle = rope.isSlippery ? '#2ecc71' : (rope.isFragile ? '#e74c3c' : '#7f8c8d');
                ctx.lineWidth = 5;
                ctx.beginPath();
                ctx.moveTo(rope.x, rope.y);
                ctx.lineTo(rope.x, rope.y + rope.length);
                ctx.stroke();
            }
        }

        ctx.fillStyle = '#2c3e50';
        ctx.beginPath();
        ctx.arc(rope.x, rope.y, 10, 0, Math.PI * 2);
        ctx.fill();
    }

    let currentCatImg = images.catFlying;
    let currentPose = 'flying';
    if (playerState === 'ATTACHED') {
        currentCatImg = attachedRope?.isSlippery ? images.slippingCatAttached : images.catAttached;
        currentPose = attachedRope?.isSlippery ? 'slipping' : 'attached';
    } else {
        if (isCatFalling) {
            currentCatImg = images.catFalling;
            currentPose = 'falling';
        }
    }

    ctx.save();
    ctx.translate(playerX, playerY); 

    if (playerState === 'ATTACHED') {
        ctx.rotate(-angle - 0.04);
    } else {
        let flightAngle = Math.atan2(velocityY, velocityX + 0.001) * 0.3;
        ctx.rotate(flightAngle);
    }

    const defaultPose = currentPose === 'flying' || currentPose === 'falling';
        if (defaultPose || isDefaultSkin(equippedSkin)) {
            if (currentCatImg.complete && currentCatImg.naturalHeight !== 0) {
                ctx.drawImage(currentCatImg, -playerWidth / 2, -playerHeight / 2, playerWidth, playerHeight);
            } else {
                ctx.fillStyle = playerState === 'ATTACHED' ? '#f39c12' : '#e67e22';
                ctx.beginPath();
                ctx.arc(0, 0, playerWidth / 2, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = '#ffffff';
                ctx.beginPath(); ctx.arc(12, -8, 6, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = '#000000';
                ctx.beginPath(); ctx.arc(14, -8, 3, 0, Math.PI * 2); ctx.fill();
            }
        } else {
            drawComposedCat(ctx, playerWidth, playerHeight, equippedSkin, currentPose, currentCatImg);
        }

    ctx.restore(); 
    ctx.restore(); 
    ctx.fillStyle = '#2c3e50';
    ctx.font = '600 28px Fredoka';
    ctx.textAlign = 'left';
    ctx.fillText(`Score: ${score}`, 30, h - 40);

    ctx.textAlign = 'right';
    ctx.fillText(`HighScore: ${highScore}`, w - 30, h - 40);
}

let animationFrameId = null; 

function gameLoop(timestamp) {
    updateGameLogic();
    draw();
    animationFrameId = requestAnimationFrame(gameLoop);
}

function stopGameLoop() {
    if (animationFrameId) {
        cancelAnimationFrame(animationFrameId);
        animationFrameId = null;
        isGameRunning = false;
    }
}


// ====== LOGICA GESTIONE INPUT (Mouse Click & Touchscreen Tap interscambiabili) ======
function handleActionInput(e) {

    if (e && e.target) {
        if (e.target.tagName === 'BUTTON' || e.target.classList.contains('icon-btn')) {
            return;
        }

        if (e.target.closest('#iubenda-cs-banner') ||
            e.target.closest('.iubenda-cs-container') ||
            e.target.classList.contains('iubenda-embed')) {
            return;
        }
    }

    if (document.getElementById('firstGameSkinPopup')) {
    return;
}

const skinCongratPopup = document.getElementById('firstGameSkinPopup');
if (skinCongratPopup) {
    return;
}

if (skinsPopup && !skinsPopup.classList.contains('hidden')) {
    return;
}

    if (showTutorialPanel) {
        closeTutorialAndResume();
        return;
    }

    if (gameState === 'NOT_STARTED') {
        return;
    }

    if (gameState === 'GAME_OVER') {
        if (currentRoomId && isMatchOver) {
            return;
        }
        resetGame();
        gameState = 'PLAYING';
        if (isMusicPlaying) {
            resumeMusic();
        } else {
            soundOn.classList.add('hidden');
            soundOff.classList.remove('hidden');
        }
        return;
    }

    if (gameState === 'PLAYING') {
        if (playerState === 'ATTACHED' || playerState === 'STOPPED') {

            if (attachedRope && attachedRope.isSlippery) {
                if (!isSlipping) {
                    isSlipping = true;
                    playSound(sounds.swing);
                    setTimeout(() => {
                        playerState = 'FLYING';
                        isSlipping = false;
                    }, 300);
                }
            } else {
                playerState = 'FLYING';
            }

            const now = Date.now();
            lastClickTime = now;

            isCatFalling = false;

            const tangentialSpeed = angularVelocity * ropeLength;

            const releaseMultiplier = 0.01;

            velocityX = tangentialSpeed * Math.cos(angle);
            velocityY = -tangentialSpeed * Math.sin(angle) * releaseMultiplier;

            if (velocityX < 7) velocityX = isMobile ? 7.5 : 8.5;
            if (velocityX > 15) velocityX = 15;
            if (velocityY < -10) velocityY = isMobile ? -7.8 : -10;
        }
    }
}

window.addEventListener('mousedown', handleActionInput);
window.addEventListener('touchstart', (e) => {
    handleActionInput(e);
}, { passive: true });

// ====== STUB CLASSIFICHE GLOBALI ED UTILITY SIMULATE ======

let currentRoomId = null;

async function joinGame(roomId) {
    currentRoomId = roomId;
    const roomRef = doc(db, "rooms", roomId);

    await updateDoc(roomRef, {
        [`players.${auth.currentUser.uid}`]: {
            name: auth.currentUser.displayName,
            score: 0
        }
    });

    onSnapshot(roomRef, (doc) => {
        if (doc.exists()) {
            const data = doc.data();
            const players = data.players || {};
            updateScoreboardUI(players);;
        }
    });
}

function updateScoreboardUI(players, matchEnded) {
    const scoreBody = document.getElementById('scoreBody');
    scoreBody.innerHTML = "";

    const sortedPlayers = Object.values(players).sort((a, b) => b.score - a.score);

    sortedPlayers.forEach((p, index) => {
        const position = index + 1;
        let medal = "";

        if (matchEnded) {
            if (position === 1) medal = "🥇 ";
            else if (position === 2) medal = "🥈 ";
            else if (position === 3) medal = "🥉 ";
        }

        const row = `<tr style="display: flex; justify-content: space-between; flex-direction: row; gap: 8px;"><td><label style="font-family: 'Fredoka', sans-serif; font-weight: 600;">${position}°</label>${medal}<label style="font-family: 'Fredoka', sans-serif; font-weight: 600;">${p.name}</label></td><td><label style="color: #1853b8; font-family: 'Fredoka', sans-serif; font-weight: 600;">${p.score}</label></td></tr>`;
        scoreBody.innerHTML += row;
    });
}

function sendMyScore(newScore) {
    if (!currentRoomId || !auth.currentUser) return;
    const roomRef = doc(db, "rooms", currentRoomId);
    updateDoc(roomRef, {
        [`players.${auth.currentUser.uid}.score`]: newScore
    });
}

window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
        e.preventDefault();
        handleActionInput(e);
    }
});

// ====== GESTIONE INSTALLAZIONE PWA ======
let deferredPrompt;
const installBtn = document.getElementById('btnInstall');
const divInstall = document.getElementById('divInstall');

function isStandalone() {
    return window.matchMedia('(display-mode: standalone)').matches || 
           window.navigator.standalone === true;
}

if (isStandalone() || localStorage.getItem('pwaInstalled') === 'true') {
    if (installBtn) {
        divInstall.style.display = 'none';
    }
}

window.addEventListener('beforeinstallprompt', (e) => {
    if (isStandalone() || localStorage.getItem('pwaInstalled') === 'true') {
        if (installBtn) divInstall.style.display = 'none';
        return;
    }

    e.preventDefault();
    deferredPrompt = e;
    
    if (installBtn) {
        divInstall.style.display = 'flex';
    }
});

if (installBtn) {
    installBtn.addEventListener('click', async () => {
        if (deferredPrompt) {
            deferredPrompt.prompt();
            
            const { outcome } = await deferredPrompt.userChoice;
            if (outcome === 'accepted') {
                console.log('L\'utente ha accettato di installare la PWA');
                localStorage.setItem('pwaInstalled', 'true');
                divInstall.style.display = 'none';
            } else {
                console.log('L\'utente ha rifiutato l\'installazione');
            }
            deferredPrompt = null;
        }
    });
}

window.addEventListener('appinstalled', () => {
    console.log('PWA installata con successo');
    logEvent('pwa', { app: 'installed' });
    localStorage.setItem('pwaInstalled', 'true');
    if (installBtn) {
        divInstall.style.display = 'none';
    }
    deferredPrompt = null;
});

const phrases = [
            "Meeooow!",
            "Hello World!",
            "Challenge your friends!",
            "Climb the leaderboard!",
            "Play Every Day!",
            "DO NOT FALL!",
            "Swing like a Pro!"
        ];

        let timeoutId = null;
        let indexQueue = [];
        let lastIndex = -1;

// (algoritmo di Fisher-Yates)
function remakeQueue() {
    indexQueue = phrases.map((_, index) => index);
    for (let i = indexQueue.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [indexQueue[i], indexQueue[j]] = [indexQueue[j], indexQueue[i]];
    }
};


function showBalloon() {
    if (phrases.length === 0) return;

    if (indexQueue.length === 0) {
        remakeQueue();
    };

    let casualIndex;

    const wrapper = document.getElementById("legendary-container");
    const balloon = document.getElementById("balloon");
    const arrow = document.getElementById("balloon-arrow");

    if (isMobile) {
                balloon.style.left = "50%";
                balloon.style.bottom = "220px";
                arrow.style.position = "relative";
                arrow.style.bottom = "80%";
                arrow.style.left = "0%";
                arrow.style.transform = "rotate(0deg)";
                balloon.style.transformOrigin = "none";
                balloon.style.transform = "translateX(-50%)";
            };

    do {
        casualIndex = indexQueue.pop();
    } while (casualIndex === lastIndex && phrases.length > 1);

    lastIndex = casualIndex;
    
    balloon.innerText = phrases[casualIndex];

    wrapper.classList.remove("active");
    void wrapper.offsetWidth; 
    wrapper.classList.add("active");

    sounds.pop.play();

    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => {
        wrapper.classList.remove("active");
    }, 2000);
}

document.getElementById("legendary-container").addEventListener('click', () => {
    showBalloon();
    logEvent('catface', { status: 'clicked' });
});

document.addEventListener("DOMContentLoaded", () => {
    const wrapper = document.getElementById("legendary-container");
    const balloon = document.getElementById("balloon");
    const arrow = document.getElementById("balloon-arrow");

    balloon.innerText = "Click me!";

    wrapper.classList.add("active");

     if (isMobile) {
                balloon.style.left = "50%";
                balloon.style.bottom = "220px";
                arrow.style.position = "relative";
                arrow.style.bottom = "80%";
                arrow.style.left = "0%";
                arrow.style.transform = "rotate(0deg)";
                balloon.style.transformOrigin = "none";
                balloon.style.transform = "translateX(-50%)";
                arrow.style.transition = "opacity 0.2s ease";
                balloon.style.transition = "opacity 0.2s ease";
            };

    timeoutId = setTimeout(() => {
        wrapper.classList.remove("active");
    }, 3000);
});

window.addEventListener('click', () => {
    settingsPanel.classList.add('hidden');
});

const openSkinsBtn = document.getElementById('openSkinsBtn');
const skinsPopup = document.getElementById('skinsPopup');
const closeSkinsBtn = document.getElementById('closeSkinsBtn');
const skinsListContainer = document.getElementById('skinsListContainer');

const blockPopupBg = (e) => {
    e.stopPropagation();
};

skinsPopup?.addEventListener('click', blockPopupBg);
skinsPopup?.addEventListener('touchstart', blockPopupBg, { passive: false });
skinsPopup?.addEventListener('pointerdown', blockPopupBg);

function createComboPreview(skinIds, size = 110, defaultImgSrc = 'assets/catPreview.webp') {
    const previewCanvas = document.createElement('canvas');
    previewCanvas.width = size;
    previewCanvas.height = size;
    previewCanvas.style.width = `${size}px`;
    previewCanvas.style.height = `${size}px`;
    previewCanvas.style.flexShrink = '0';
    previewCanvas.style.borderRadius = '10px';
    previewCanvas.style.background = 'rgba(3, 146, 241, 0.1)';
    renderComboPreviewCanvas(previewCanvas, skinIds, 'attached', defaultImgSrc);
    return previewCanvas;
}

function createRarityBadge(rarityInfo) {
    const badge = document.createElement('span');
    badge.textContent = rarityInfo.tier;
    badge.style.font = '600 14px Fredoka';
    badge.style.padding = '2px 8px';
    badge.style.borderRadius = '999px';
    badge.style.color = '#ffffff';
    badge.style.backgroundColor = rarityInfo.color;
    badge.style.flexShrink = '0';
    return badge;
}

function renderSkinsPopup() {
    const partsByPose = getSkinParts();
    const flyingParts = partsByPose.attached || { head: [], body: [], tail: [] };
    const unlockedComboKeys = new Set(getUnlockedCombos());
    const current = getEquippedSkin();
    const cumulativeTotal = getCumulativeSkinScore();
    const claimState = canClaimComboTarget(cumulativeTotal, highScore, 'attached');
    const unlockedFullSkins = getUnlockedFullSkins();

    skinsListContainer.innerHTML = '';
    skinsListContainer.style.display = 'flex';
    skinsListContainer.style.flexDirection = 'column';
    skinsListContainer.style.gap = '10px';
    skinsListContainer.style.overflow = 'hidden';

    const activeTarget = getOrCreateComboTarget('attached', highScore);
    const targetRow = document.createElement('div');
    targetRow.style.display = 'flex';
    targetRow.style.alignItems = 'center';
    targetRow.style.gap = '10px';
    targetRow.style.margin = '0 0 12px';
    targetRow.style.flexShrink = '0';

    const targetTextWrap = document.createElement('div');
    targetTextWrap.style.display = 'flex';
    targetTextWrap.style.flexDirection = 'column';
    targetTextWrap.style.gap = '4px';

    const targetInfo = document.createElement('p');
    targetInfo.style.margin = '0';
    targetInfo.style.fontWeight = '600';

    if (activeTarget) {
        const targetRarity = getComboRarityInfo(activeTarget.skin, 'attached');
        const headName = getPartById('head', activeTarget.skin.head, 'attached')?.name || activeTarget.names.head;
        const bodyName = getPartById('body', activeTarget.skin.body, 'attached')?.name || activeTarget.names.body;
        const tailName = getPartById('tail', activeTarget.skin.tail, 'attached')?.name || activeTarget.names.tail;

        targetRow.appendChild(createComboPreview(activeTarget.skin, 64));
        targetInfo.textContent =
            `Next Skin: ${headName} + ${bodyName} + ${tailName}`;
        targetInfo.style.font = '600 18px Fredoka';
        targetTextWrap.appendChild(targetInfo);
        targetTextWrap.appendChild(createRarityBadge(targetRarity));

        const unlockBtn = document.createElement('button');
        unlockBtn.type = 'button';
        unlockBtn.id = 'unlockComboBtn';

        unlockBtn.textContent = claimState.canClaim
            ?  'Claim'
            : `Unlock (${claimState.bestAvailableScore}/${claimState.target.requiredScore})` ;
        unlockBtn.style.font = '600 20px Fredoka';
        unlockBtn.style.boxShadow = 'none';
        unlockBtn.disabled = !claimState.canClaim;
        unlockBtn.style.opacity = claimState.canClaim ? '1' : '0.5';
        unlockBtn.style.cursor = claimState.canClaim ? 'pointer' : 'not-allowed';
        unlockBtn.style.backgroundColor = claimState.canClaim ? '#2ecc71' : '';

       unlockBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const currentCumulative = getCumulativeSkinScore();
    const result = claimComboTarget(currentCumulative, highScore, 'attached');
    if (result.unlocked) {
        renderSkinsPopup();
    }

    logEvent('skin', { status: 'claimed' });
});

        targetTextWrap.appendChild(unlockBtn);
    } else {
        targetInfo.textContent = 'No more skins to unlock!';
        targetTextWrap.appendChild(targetInfo);
    }
    targetRow.appendChild(targetTextWrap);
    skinsListContainer.appendChild(targetRow);

    const unlockedTitle = document.createElement('h4');
    unlockedTitle.textContent = `Skins (${unlockedComboKeys.size + unlockedFullSkins.length + 1} / 218)`;
    unlockedTitle.style.font = '600 18px Fredoka';
    unlockedTitle.style.margin = '10px 0 6px';
    unlockedTitle.style.flexShrink = '0';
    skinsListContainer.appendChild(unlockedTitle);

    const grid = document.createElement('div');
    grid.style.display = 'grid';
    grid.style.gridTemplateColumns = 'repeat(2, minmax(0, 1fr))';
    grid.style.gap = '8px';
    grid.style.overflowY = 'auto';
    grid.style.maxHeight = '260px';
    grid.style.paddingRight = '4px';

    const isDefaultEquipped = isDefaultSkin(current);
    const defaultBtn = document.createElement('button');
    defaultBtn.type = 'button';
    defaultBtn.style.display = 'flex';
    defaultBtn.style.flexDirection = 'column';
    defaultBtn.style.alignItems = 'center';
    defaultBtn.style.justifyContent = 'flex-start';
    defaultBtn.style.gap = '6px';
    defaultBtn.style.padding = '8px';
    defaultBtn.style.textAlign = 'center';
    defaultBtn.style.fontWeight = isDefaultEquipped ? '700' : '400';
    defaultBtn.style.boxShadow = 'none';

    const defaultBadge = document.createElement('span');
    defaultBadge.textContent = 'Default';
    defaultBadge.style.font = '600 14px Fredoka';
    defaultBadge.style.padding = '2px 8px';
    defaultBadge.style.borderRadius = '999px';
    defaultBadge.style.color = '#ffffff';
    defaultBadge.style.backgroundColor = '#64748b';
    defaultBadge.style.flexShrink = '0';

    const defaultEquippedLabel = document.createElement('span');
    defaultEquippedLabel.textContent = 'Equipped';
    defaultEquippedLabel.style.font = '600 14px Fredoka';
    defaultEquippedLabel.style.minHeight = '16px';
    defaultEquippedLabel.style.lineHeight = '16px';
    defaultEquippedLabel.style.visibility = isDefaultEquipped ? 'visible' : 'hidden';

    defaultBtn.appendChild(defaultBadge);
    defaultBtn.appendChild(createComboPreview(DEFAULT_SKIN, 96));
    defaultBtn.appendChild(defaultEquippedLabel);

    defaultBtn.addEventListener('click', () => {
        equippedSkin = resetToDefaultSkin();
        renderSkinsPopup();
    });

    grid.appendChild(defaultBtn);

    const heads = flyingParts.head || [];
    const bodies = flyingParts.body || [];
    const tails = flyingParts.tail || [];

    for (const h of heads) {
        for (const b of bodies) {
            for (const t of tails) {
                const key = `${h.id}|${b.id}|${t.id}`;
                if (!unlockedComboKeys.has(key)) continue;

                const skinCombo = { head: h.id, body: b.id, tail: t.id };
                const rarityInfo = getComboRarityInfo(skinCombo, 'attached');
                const isEquipped =
                    !isDefaultSkin(current) &&
                    current.head === h.id &&
                    current.body === b.id &&
                    current.tail === t.id;

                const btn = document.createElement('button');
                btn.type = 'button';
                btn.style.display = 'flex';
                btn.style.flexDirection = 'column';
                btn.style.alignItems = 'center';
                btn.style.justifyContent = 'flex-start';
                btn.style.gap = '6px';
                btn.style.padding = '8px';
                btn.style.textAlign = 'center';
                btn.style.fontWeight = isEquipped ? '700' : '400';
                btn.style.boxShadow = 'none';

                btn.appendChild(createRarityBadge(rarityInfo));
                btn.appendChild(createComboPreview(skinCombo, 96));

                const equippedLabel = document.createElement('span');
                equippedLabel.textContent = 'Equipped';
                equippedLabel.style.font = '600 14px Fredoka';
                equippedLabel.style.minHeight = '16px';
                equippedLabel.style.lineHeight = '16px';
                equippedLabel.style.visibility = isEquipped ? 'visible' : 'hidden';
                btn.appendChild(equippedLabel);

                btn.addEventListener('click', () => {
                    equippedSkin = skinCombo;
                    saveEquippedSkin(equippedSkin);
                    renderSkinsPopup();
                });

                grid.appendChild(btn);

            }
        }
    }

    for (const fullSkin of unlockedFullSkins) {
    const isEquipped = current?.id === fullSkin.id || current?.fullSkinId === fullSkin.id;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.style.display = 'flex';
    btn.style.flexDirection = 'column';
    btn.style.alignItems = 'center';
    btn.style.justifyContent = 'flex-start';
    btn.style.gap = '6px';
    btn.style.padding = '8px';
    btn.style.textAlign = 'center';
    btn.style.fontWeight = isEquipped ? '700' : '400';
    btn.style.boxShadow = 'none';

    btn.appendChild(createRarityBadge({
        tier: fullSkin.tier || 'Special',
        color: fullSkin.color || '#0ea5e9'
    }));
    btn.appendChild(createComboPreview(fullSkin, 96));

    const equippedLabel = document.createElement('span');
    equippedLabel.textContent = 'Equipped';
    equippedLabel.style.font = '600 14px Fredoka';
    equippedLabel.style.minHeight = '16px';
    equippedLabel.style.lineHeight = '16px';
    equippedLabel.style.visibility = isEquipped ? 'visible' : 'hidden';
    btn.appendChild(equippedLabel);

    btn.addEventListener('click', () => {
        equippedSkin = { fullSkinId: fullSkin.id, ...fullSkin };
        saveEquippedSkin(equippedSkin);
        renderSkinsPopup();
    });

    grid.appendChild(btn);
}

    skinsListContainer.appendChild(grid);
}

openSkinsBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    renderSkinsPopup();
    skinsPopup.classList.remove('hidden');
    skinsPopup.style.display = 'flex';
});

closeSkinsBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    skinsPopup.classList.add('hidden');
    skinsPopup.style.display = 'none';
});

function showFirstGameSkinCongratulationPopup(comboItem = null) {
    const existing = document.getElementById('firstGameSkinPopup');
    if (existing) existing.remove();

    const overlay = document.createElement('div');
    overlay.id = 'firstGameSkinPopup';
    overlay.style.position = 'fixed';
    overlay.style.inset = '0';
    overlay.style.background = 'rgba(0, 0, 0, 0.55)';
    overlay.style.display = 'flex';
    overlay.style.alignItems = 'center';
    overlay.style.justifyContent = 'center';
    overlay.style.zIndex = '100001';
    overlay.style.padding = '16px';

    overlay.addEventListener('click', (e) => {
    e.stopPropagation();
    e.preventDefault();
});

    const card = document.createElement('div');
    card.style.background = '#ffffff';
    card.style.color = '#1e293b';
    card.style.borderRadius = '16px';
    card.style.padding = '20px';
    card.style.maxWidth = '340px';
    card.style.width = '100%';
    card.style.textAlign = 'center';
    card.style.display = 'flex';
    card.style.flexDirection = 'column';
    card.style.alignItems = 'center';
    card.style.gap = '12px';

    const title = document.createElement('h3');
    title.textContent = 'Well Done! You unlocked a new skin!';
    title.style.font = '600 20px Fredoka';
    title.style.margin = '0 12px';

    card.appendChild(title);

    const stopBgEvents = (e) => {
    e.stopPropagation();
};

overlay.addEventListener('touchstart', stopBgEvents, { passive: false });
overlay.addEventListener('pointerdown', stopBgEvents);
card.addEventListener('click', stopBgEvents);
card.addEventListener('touchstart', stopBgEvents, { passive: false });
card.addEventListener('pointerdown', stopBgEvents);

    if (comboItem && comboItem.skin) {
        const skinCard = document.createElement('div');
        skinCard.style.width = '100%';
        skinCard.style.padding = '12px';
        skinCard.style.borderRadius = '12px';
        skinCard.style.background = 'rgba(3, 146, 241, 0.08)';
        skinCard.style.display = 'flex';
        skinCard.style.flexDirection = 'column';
        skinCard.style.alignItems = 'center';
        skinCard.style.gap = '8px';

        const rarityInfo = getComboRarityInfo(comboItem.skin, 'attached');
        const headName = getPartById('head', comboItem.skin.head, 'attached')?.name || comboItem.names?.head || comboItem.skin.head;
        const bodyName = getPartById('body', comboItem.skin.body, 'attached')?.name || comboItem.names?.body || comboItem.skin.body;
        const tailName = getPartById('tail', comboItem.skin.tail, 'attached')?.name || comboItem.names?.tail || comboItem.skin.tail;

        const comboName = document.createElement('p');
        comboName.textContent = `${headName} + ${bodyName} + ${tailName}`;
        comboName.style.margin = '0';
        comboName.style.font = '600 16px Fredoka';

        skinCard.appendChild(createRarityBadge(rarityInfo));
        skinCard.appendChild(createComboPreview(comboItem.skin, 96));
        skinCard.appendChild(comboName);

        card.appendChild(skinCard);
    } else if (comboItem && comboItem.src) {
    const skinCard = document.createElement('div');
    skinCard.style.width = '100%';
    skinCard.style.padding = '12px';
    skinCard.style.borderRadius = '12px';
    skinCard.style.background = 'rgba(3, 146, 241, 0.08)';
    skinCard.style.display = 'flex';
    skinCard.style.flexDirection = 'column';
    skinCard.style.alignItems = 'center';
    skinCard.style.gap = '8px';

    const rarityInfo = {
        tier: comboItem.tier || 'Special',
        color: comboItem.color || '#0ea5e9'
    };

    const comboName = document.createElement('p');
    comboName.textContent = comboItem.name || comboItem.id;
    comboName.style.margin = '0';
    comboName.style.font = '600 16px Fredoka';

    skinCard.appendChild(createRarityBadge(rarityInfo));
    skinCard.appendChild(createComboPreview(comboItem, 96));
    skinCard.appendChild(comboName);

    card.appendChild(skinCard);
}

    const goToSkinsBtn = document.createElement('button');
    goToSkinsBtn.type = 'button';
    goToSkinsBtn.textContent = 'Go to Skins';
    goToSkinsBtn.style.padding = '10px 14px';
    goToSkinsBtn.style.borderRadius = '10px';
    goToSkinsBtn.style.cursor = 'pointer';
    goToSkinsBtn.style.font = '600 20px Fredoka';

    goToSkinsBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        overlay.remove();
        renderSkinsPopup();
        skinsPopup.classList.remove('hidden');
        skinsPopup.style.display = 'flex';
    });

    card.appendChild(goToSkinsBtn);
    overlay.appendChild(card);

    document.body.appendChild(overlay);
}
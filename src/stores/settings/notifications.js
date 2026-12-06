import { defineStore } from 'pinia';
import { ref } from 'vue';
import { toast } from 'vue-sonner';
import { useI18n } from 'vue-i18n';

import { sharedFeedFiltersDefaults } from '../../shared/constants';
import { useModalStore } from '../modal';
import { useVrStore } from '../vr';

import configRepository from '../../services/config';

const audioMimeTypes = {
    '.mp3': 'audio/mpeg',
    '.wav': 'audio/wav',
    '.ogg': 'audio/ogg',
    '.oga': 'audio/ogg',
    '.opus': 'audio/ogg',
    '.flac': 'audio/flac',
    '.m4a': 'audio/mp4',
    '.mp4': 'audio/mp4',
    '.aac': 'audio/aac',
    '.webm': 'audio/webm',
    '.weba': 'audio/webm'
};

// shortcut: VRChat's queue-ready hold time is unverified, raise if slots stay open longer
const ALARM_REPEAT_MAX_MS = 60_000;

/**
 * @param {number} volume - 0 to 1
 * @param {() => void} onEnded
 * @returns {{ ctx: AudioContext; master: GainNode }}
 */
function playAlarmChime(volume, onEnded) {
    const ctx = new AudioContext();
    const master = ctx.createGain();
    master.gain.value = volume;
    master.connect(ctx.destination);
    const envelope = ctx.createGain();
    envelope.connect(master);
    [880, 1320].forEach((frequency, i) => {
        const start = ctx.currentTime + i * 0.15;
        const osc = ctx.createOscillator();
        osc.frequency.value = frequency;
        osc.connect(envelope);
        envelope.gain.setValueAtTime(0.3, start);
        envelope.gain.exponentialRampToValueAtTime(0.001, start + 0.15);
        osc.start(start);
        osc.stop(start + 0.15);
        if (i === 1) {
            osc.onended = () => {
                ctx.close().catch(() => {});
                onEnded();
            };
        }
    });
    return { ctx, master };
}

/**
 * @param {string} path
 * @returns {Promise<HTMLAudioElement | null>}
 */
async function loadAlarmAudio(path) {
    const mimeType = audioMimeTypes[path.slice(path.lastIndexOf('.')).toLowerCase()];
    if (!mimeType) {
        return null;
    }
    const base64 = await AppApi.GetAudioBase64(path).catch(() => null);
    if (!base64) {
        return null;
    }
    return new Audio(`data:${mimeType};base64,${base64}`);
}

export const useNotificationsSettingsStore = defineStore('NotificationsSettings', () => {
    const vrStore = useVrStore();
    const modalStore = useModalStore();

    const { t } = useI18n();

    const overlayToast = ref('Game Running');
    const openVR = ref(false);
    const overlayNotifications = ref(true);
    const xsNotifications = ref(true);
    const ovrtHudNotifications = ref(true);
    const ovrtWristNotifications = ref(false);
    const imageNotifications = ref(true);
    const desktopToast = ref('Never');
    const afkDesktopToast = ref(false);
    const notificationAlarmSound = ref('');
    const notificationAlarmVolume = ref(100);
    const notificationAlarmRepeat = ref(false);
    let notificationAlarmAudio = null;
    let activeAlarmChime = null;
    let stopAlarmRepeat = null;
    const isNotificationAlarmPlaying = ref(false);
    const notificationTTS = ref('Never');
    const notificationTTSNickName = ref(false);
    const inventoryBundleNotifications = ref(true);
    const freeStoreItemNotifications = ref(true);
    const sharedFeedFilters = ref({
        noty: {
            Location: 'Off',
            OnPlayerJoined: 'VIP',
            OnPlayerLeft: 'VIP',
            OnPlayerJoining: 'VIP',
            Online: 'VIP',
            Offline: 'VIP',
            GPS: 'Off',
            Status: 'Off',
            Bio: 'Off',
            invite: 'Friends',
            requestInvite: 'Friends',
            inviteResponse: 'Friends',
            requestInviteResponse: 'Friends',
            boop: 'Friends',
            friendRequest: 'On',
            Friend: 'On',
            Unfriend: 'On',
            DisplayName: 'VIP',
            TrustLevel: 'VIP',
            groupChange: 'On',
            'group.announcement': 'On',
            'group.event.created': 'On',
            'group.event.starting': 'On',
            'group.informative': 'On',
            'group.invite': 'On',
            'group.joinRequest': 'Off',
            'group.transfer': 'On',
            'group.queueReady': 'On',
            'instance.closed': 'On',
            PortalSpawn: 'Everyone',
            Event: 'On',
            External: 'On',
            VideoPlay: 'Off',
            BlockedOnPlayerJoined: 'Off',
            BlockedOnPlayerLeft: 'Off',
            MutedOnPlayerJoined: 'Off',
            MutedOnPlayerLeft: 'Off',
            AvatarChange: 'Off',
            ChatBoxMessage: 'Off',
            Blocked: 'Off',
            Unblocked: 'Off',
            Muted: 'Off',
            Unmuted: 'Off'
        },
        wrist: {
            Location: 'On',
            OnPlayerJoined: 'Everyone',
            OnPlayerLeft: 'Everyone',
            OnPlayerJoining: 'Friends',
            Online: 'Friends',
            Offline: 'Friends',
            GPS: 'Friends',
            Status: 'Friends',
            Bio: 'Off',
            invite: 'Friends',
            requestInvite: 'Friends',
            inviteResponse: 'Friends',
            requestInviteResponse: 'Friends',
            boop: 'Friends',
            friendRequest: 'On',
            Friend: 'On',
            Unfriend: 'On',
            DisplayName: 'Friends',
            TrustLevel: 'Friends',
            groupChange: 'On',
            'group.announcement': 'On',
            'group.event.created': 'On',
            'group.event.starting': 'On',
            'group.informative': 'On',
            'group.invite': 'On',
            'group.joinRequest': 'On',
            'group.transfer': 'On',
            'group.queueReady': 'On',
            'instance.closed': 'On',
            PortalSpawn: 'Everyone',
            Event: 'On',
            External: 'On',
            VideoPlay: 'On',
            BlockedOnPlayerJoined: 'Off',
            BlockedOnPlayerLeft: 'Off',
            MutedOnPlayerJoined: 'Off',
            MutedOnPlayerLeft: 'Off',
            AvatarChange: 'Everyone',
            ChatBoxMessage: 'Off',
            Blocked: 'On',
            Unblocked: 'On',
            Muted: 'On',
            Unmuted: 'On'
        },
        alarm: { ...sharedFeedFiltersDefaults.alarm }
    });
    const isTestTTSVisible = ref(false);
    const notificationTTSVoice = ref(0);
    const TTSvoices = ref([]);
    const notificationTTSTest = ref('');
    const notificationPosition = ref('topCenter');
    const notificationTimeout = ref(3000);

    async function initNotificationsSettings() {
        const [
            overlayToastConfig,
            overlayNotificationsConfig,
            openVRConfig,
            xsNotificationsConfig,
            ovrtHudNotificationsConfig,
            ovrtWristNotificationsConfig,
            imageNotificationsConfig,
            desktopToastConfig,
            afkDesktopToastConfig,
            queueReadyAlarmConfig,
            notificationAlarmSoundConfig,
            notificationAlarmVolumeConfig,
            notificationAlarmRepeatConfig,
            notificationTTSConfig,
            notificationTTSNickNameConfig,
            inventoryBundleNotificationsConfig,
            freeStoreItemNotificationsConfig,
            sharedFeedFiltersConfig,
            notificationTTSVoiceConfig,
            notificationPositionConfig,
            notificationTimeoutConfig
        ] = await Promise.all([
            configRepository.getString('VRCX_overlayToast', 'Game Running'),
            configRepository.getBool('VRCX_overlayNotifications', true),
            configRepository.getBool('openVR', false),
            configRepository.getBool('VRCX_xsNotifications', true),
            configRepository.getBool('VRCX_ovrtHudNotifications', true),
            configRepository.getBool('VRCX_ovrtWristNotifications', false),
            configRepository.getBool('VRCX_imageNotifications', true),
            configRepository.getString('VRCX_desktopToast', 'Never'),
            configRepository.getBool('VRCX_afkDesktopToast', false),
            configRepository.getBool('VRCX_queueReadyAlarm', false),
            configRepository.getString('VRCX_notificationAlarmSound', ''),
            configRepository.getInt('VRCX_notificationAlarmVolume', 100),
            configRepository.getBool('VRCX_notificationAlarmRepeat', false),
            configRepository.getString('VRCX_notificationTTS', 'Never'),
            configRepository.getBool('VRCX_notificationTTSNickName', false),
            configRepository.getBool('VRCX_inventoryBundleNotifications', true),
            configRepository.getBool('VRCX_freeStoreItemNotifications', true),
            configRepository.getString('sharedFeedFilters', JSON.stringify(sharedFeedFiltersDefaults)),
            configRepository.getString('VRCX_notificationTTSVoice', '0'),
            configRepository.getString('VRCX_notificationPosition', 'topCenter'),
            configRepository.getString('VRCX_notificationTimeout', '3000')
        ]);

        overlayToast.value = overlayToastConfig;
        openVR.value = openVRConfig;
        overlayNotifications.value = overlayNotificationsConfig;
        xsNotifications.value = xsNotificationsConfig;
        ovrtHudNotifications.value = ovrtHudNotificationsConfig;
        ovrtWristNotifications.value = ovrtWristNotificationsConfig;
        imageNotifications.value = imageNotificationsConfig;
        desktopToast.value = desktopToastConfig;
        afkDesktopToast.value = afkDesktopToastConfig;
        notificationAlarmSound.value = notificationAlarmSoundConfig;
        notificationAlarmVolume.value = notificationAlarmVolumeConfig;
        notificationAlarmRepeat.value = notificationAlarmRepeatConfig;
        notificationTTS.value = notificationTTSConfig;
        notificationTTSNickName.value = notificationTTSNickNameConfig;
        inventoryBundleNotifications.value = inventoryBundleNotificationsConfig;
        freeStoreItemNotifications.value = freeStoreItemNotificationsConfig;
        sharedFeedFilters.value = JSON.parse(sharedFeedFiltersConfig);
        notificationTTSVoice.value = Number(notificationTTSVoiceConfig);
        TTSvoices.value = speechSynthesis.getVoices();
        notificationPosition.value = notificationPositionConfig;
        notificationTimeout.value = Number(notificationTimeoutConfig);

        initSharedFeedFilters(queueReadyAlarmConfig);

        setTimeout(() => {
            // some workaround for failing to get voice list first run
            updateTTSVoices();
        }, 5000);
    }

    initNotificationsSettings();

    function setOverlayToast(value) {
        overlayToast.value = value;
        configRepository.setString('VRCX_overlayToast', value);
    }
    function setOverlayNotifications() {
        overlayNotifications.value = !overlayNotifications.value;
        configRepository.setBool('VRCX_overlayNotifications', overlayNotifications.value);
    }
    function setOpenVR() {
        openVR.value = !openVR.value;
        configRepository.setBool('openVR', openVR.value);
    }
    function setXsNotifications() {
        xsNotifications.value = !xsNotifications.value;
        configRepository.setBool('VRCX_xsNotifications', xsNotifications.value);
    }
    function setOvrtHudNotifications() {
        ovrtHudNotifications.value = !ovrtHudNotifications.value;
        configRepository.setBool('VRCX_ovrtHudNotifications', ovrtHudNotifications.value);
    }
    function setOvrtWristNotifications() {
        ovrtWristNotifications.value = !ovrtWristNotifications.value;
        configRepository.setBool('VRCX_ovrtWristNotifications', ovrtWristNotifications.value);
    }
    function setImageNotifications() {
        imageNotifications.value = !imageNotifications.value;
        configRepository.setBool('VRCX_imageNotifications', imageNotifications.value);
    }

    function changeNotificationPosition(value) {
        notificationPosition.value = value;
        configRepository.setString('VRCX_notificationPosition', notificationPosition.value);
        vrStore.updateVRConfigVars();
    }
    /**
     * @param {string} value
     */
    function setDesktopToast(value) {
        desktopToast.value = value;
        configRepository.setString('VRCX_desktopToast', value);
    }
    function setAfkDesktopToast() {
        afkDesktopToast.value = !afkDesktopToast.value;
        configRepository.setBool('VRCX_afkDesktopToast', afkDesktopToast.value);
    }
    async function browseNotificationAlarmSound() {
        const patterns = Object.keys(audioMimeTypes)
            .map((ext) => `*${ext}`)
            .join(';');
        const path = LINUX
            ? await window.electron.openFileDialog()
            : await AppApi.OpenFileSelectorDialog('', '.mp3', `Audio Files (${patterns})|${patterns}`);
        if (!path) {
            return;
        }
        const audio = await loadAlarmAudio(path);
        if (!audio) {
            toast.error(t('view.settings.notifications.notifications.notification_alarm_sound_invalid'));
            return;
        }
        stopNotificationAlarm();
        notificationAlarmSound.value = path;
        notificationAlarmAudio = audio;
        configRepository.setString('VRCX_notificationAlarmSound', path);
    }
    function clearNotificationAlarmSound() {
        stopNotificationAlarm();
        notificationAlarmSound.value = '';
        notificationAlarmAudio = null;
        configRepository.remove('VRCX_notificationAlarmSound');
    }
    /**
     * @param {number} volume - 0 to 1
     */
    function startAlarmChime(volume) {
        const chime = playAlarmChime(volume, () => {
            if (activeAlarmChime !== chime) {
                return;
            }
            if (stopAlarmRepeat) {
                // stopNotificationAlarm clears activeAlarmChime, which cancels the pending restart
                setTimeout(() => {
                    if (activeAlarmChime === chime) {
                        startAlarmChime(notificationAlarmVolume.value / 100);
                    }
                }, 1000);
                return;
            }
            activeAlarmChime = null;
            isNotificationAlarmPlaying.value = false;
        });
        activeAlarmChime = chime;
        isNotificationAlarmPlaying.value = true;
    }
    /**
     * @param {{ repeat?: boolean }} [options] - Repeat: loop until the window is focused, if the setting is on
     */
    async function playNotificationAlarm({ repeat = false } = {}) {
        const path = notificationAlarmSound.value;
        if (path && !notificationAlarmAudio) {
            const audio = await loadAlarmAudio(path);
            // an overlapping call may have loaded it first; keep that one so stop can still reach it
            if (path === notificationAlarmSound.value && !notificationAlarmAudio) {
                notificationAlarmAudio = audio;
            }
        }
        stopNotificationAlarm();
        const volume = notificationAlarmVolume.value / 100;
        if (repeat && notificationAlarmRepeat.value && !document.hasFocus()) {
            const timer = setTimeout(stopNotificationAlarm, ALARM_REPEAT_MAX_MS);
            window.addEventListener('focus', stopNotificationAlarm, { once: true });
            stopAlarmRepeat = () => {
                clearTimeout(timer);
                window.removeEventListener('focus', stopNotificationAlarm);
            };
        }
        if (!path || !notificationAlarmAudio) {
            startAlarmChime(volume);
            return;
        }
        notificationAlarmAudio.volume = volume;
        notificationAlarmAudio.loop = Boolean(stopAlarmRepeat);
        notificationAlarmAudio.onended = () => {
            isNotificationAlarmPlaying.value = false;
        };
        isNotificationAlarmPlaying.value = true;
        notificationAlarmAudio.play().catch(() => startAlarmChime(volume));
    }
    function stopNotificationAlarm() {
        stopAlarmRepeat?.();
        stopAlarmRepeat = null;
        if (activeAlarmChime) {
            activeAlarmChime.ctx.close().catch(() => {});
            activeAlarmChime = null;
        }
        if (notificationAlarmAudio) {
            notificationAlarmAudio.loop = false;
            notificationAlarmAudio.pause();
            notificationAlarmAudio.currentTime = 0;
        }
        isNotificationAlarmPlaying.value = false;
    }
    /**
     * @param {number} value - 0 to 100
     */
    function setNotificationAlarmVolume(value) {
        notificationAlarmVolume.value = value;
        configRepository.setInt('VRCX_notificationAlarmVolume', value);
        const volume = value / 100;
        if (notificationAlarmAudio) {
            notificationAlarmAudio.volume = volume;
        }
        if (activeAlarmChime) {
            activeAlarmChime.master.gain.value = volume;
        }
    }
    function setNotificationAlarmRepeat() {
        notificationAlarmRepeat.value = !notificationAlarmRepeat.value;
        configRepository.setBool('VRCX_notificationAlarmRepeat', notificationAlarmRepeat.value);
    }
    /**
     * @param {string} value
     */
    function setNotificationTTS(value) {
        notificationTTS.value = value;
        configRepository.setString('VRCX_notificationTTS', value);
    }
    function setNotificationTTSNickName() {
        notificationTTSNickName.value = !notificationTTSNickName.value;
        configRepository.setBool('VRCX_notificationTTSNickName', notificationTTSNickName.value);
    }
    function setInventoryBundleNotifications() {
        inventoryBundleNotifications.value = !inventoryBundleNotifications.value;
        configRepository.setBool('VRCX_inventoryBundleNotifications', inventoryBundleNotifications.value);
    }
    function setFreeStoreItemNotifications() {
        freeStoreItemNotifications.value = !freeStoreItemNotifications.value;
        configRepository.setBool('VRCX_freeStoreItemNotifications', freeStoreItemNotifications.value);
    }
    /**
     * @param {boolean} queueReadyAlarm
     */
    function initSharedFeedFilters(queueReadyAlarm) {
        if (!sharedFeedFilters.value.noty.Blocked) {
            sharedFeedFilters.value.noty.Blocked = 'Off';
            sharedFeedFilters.value.noty.Unblocked = 'Off';
            sharedFeedFilters.value.noty.Muted = 'Off';
            sharedFeedFilters.value.noty.Unmuted = 'Off';
            sharedFeedFilters.value.wrist.Blocked = 'On';
            sharedFeedFilters.value.wrist.Unblocked = 'On';
            sharedFeedFilters.value.wrist.Muted = 'On';
            sharedFeedFilters.value.wrist.Unmuted = 'On';
        }
        if (!sharedFeedFilters.value.noty['group.announcement']) {
            sharedFeedFilters.value.noty['group.announcement'] = 'On';
            sharedFeedFilters.value.noty['group.informative'] = 'On';
            sharedFeedFilters.value.noty['group.invite'] = 'On';
            sharedFeedFilters.value.noty['group.joinRequest'] = 'Off';
            sharedFeedFilters.value.wrist['group.announcement'] = 'On';
            sharedFeedFilters.value.wrist['group.informative'] = 'On';
            sharedFeedFilters.value.wrist['group.invite'] = 'On';
            sharedFeedFilters.value.wrist['group.joinRequest'] = 'On';
        }
        if (!sharedFeedFilters.value.noty['group.event.created']) {
            sharedFeedFilters.value.noty['group.event.created'] = sharedFeedFilters.value.noty['group.announcement'];
            sharedFeedFilters.value.wrist['group.event.created'] = sharedFeedFilters.value.wrist['group.announcement'];
            sharedFeedFilters.value.noty['group.event.starting'] = sharedFeedFilters.value.noty['group.announcement'];
            sharedFeedFilters.value.wrist['group.event.starting'] = sharedFeedFilters.value.wrist['group.announcement'];
        }
        if (!sharedFeedFilters.value.noty['group.queueReady']) {
            sharedFeedFilters.value.noty['group.queueReady'] = 'On';
            sharedFeedFilters.value.wrist['group.queueReady'] = 'On';
        }
        if (!sharedFeedFilters.value.noty['instance.closed']) {
            sharedFeedFilters.value.noty['instance.closed'] = 'On';
            sharedFeedFilters.value.wrist['instance.closed'] = 'On';
        }
        if (!sharedFeedFilters.value.noty.External) {
            sharedFeedFilters.value.noty.External = 'On';
            sharedFeedFilters.value.wrist.External = 'On';
        }
        if (!sharedFeedFilters.value.noty.groupChange) {
            sharedFeedFilters.value.noty.groupChange = 'On';
            sharedFeedFilters.value.wrist.groupChange = 'On';
        }
        if (!sharedFeedFilters.value.noty['group.transfer']) {
            sharedFeedFilters.value.noty['group.transfer'] = 'On';
            sharedFeedFilters.value.wrist['group.transfer'] = 'On';
        }
        if (!sharedFeedFilters.value.noty.boop || sharedFeedFilters.value.noty.boop === 'On') {
            sharedFeedFilters.value.noty.boop = 'Friends';
        }
        if (!sharedFeedFilters.value.wrist.boop || sharedFeedFilters.value.wrist.boop === 'On') {
            sharedFeedFilters.value.wrist.boop = 'Friends';
        }
        if (!sharedFeedFilters.value.alarm) {
            sharedFeedFilters.value.alarm = { ...sharedFeedFiltersDefaults.alarm };
            if (queueReadyAlarm) {
                sharedFeedFilters.value.alarm['group.queueReady'] = 'On';
            }
            configRepository.setString('sharedFeedFilters', JSON.stringify(sharedFeedFilters.value));
            configRepository.remove('VRCX_queueReadyAlarm');
        }
        if (!sharedFeedFilters.value.noty.Bio) {
            sharedFeedFilters.value.noty.Bio = 'Off';
            sharedFeedFilters.value.wrist.Bio = 'Off';
            sharedFeedFilters.value.alarm.Bio = 'Off';
        }
    }
    function setNotificationTTSVoice(index) {
        notificationTTSVoice.value = index;
        configRepository.setString('VRCX_notificationTTSVoice', notificationTTSVoice.value.toString());
    }

    function getTTSVoiceName() {
        let voices;
        if (WINDOWS) {
            voices = speechSynthesis.getVoices();
        } else {
            voices = TTSvoices.value;
        }
        if (voices.length === 0) {
            return '';
        }
        if (notificationTTSVoice.value >= voices.length) {
            setNotificationTTSVoice(0);
        }
        return voices[notificationTTSVoice.value].name;
    }

    async function changeTTSVoice(index) {
        setNotificationTTSVoice(index);
        let voices;
        if (WINDOWS) {
            voices = speechSynthesis.getVoices();
        } else {
            voices = TTSvoices.value;
        }
        if (voices.length === 0) {
            return;
        }
        const voiceName = voices[index].name;
        speechSynthesis.cancel();
        speak(voiceName);
    }

    function updateTTSVoices() {
        TTSvoices.value = speechSynthesis.getVoices();
        if (LINUX) {
            const voices = speechSynthesis.getVoices();
            let uniqueVoices = [];
            voices.forEach((voice) => {
                if (!uniqueVoices.some((v) => v.lang === voice.lang)) {
                    uniqueVoices.push(voice);
                }
            });
            uniqueVoices = uniqueVoices.filter((v) => v.lang.startsWith('en'));
            TTSvoices.value = uniqueVoices;
        }
    }
    async function saveNotificationTTS(value) {
        speechSynthesis.cancel();
        if ((await configRepository.getString('VRCX_notificationTTS')) === 'Never' && value !== 'Never') {
            speak('Notification text-to-speech enabled');
        }
        setNotificationTTS(value);
    }

    function testNotificationTTS() {
        speechSynthesis.cancel();
        speak(notificationTTSTest.value);
    }

    function speak(text) {
        const tts = new SpeechSynthesisUtterance();
        const voices = speechSynthesis.getVoices();
        if (voices.length === 0) {
            return;
        }
        let index = 0;
        if (notificationTTSVoice.value < voices.length) {
            index = notificationTTSVoice.value;
        }
        tts.voice = voices[index];
        tts.text = text;
        speechSynthesis.speak(tts);
    }

    /**
     * @param {number} seconds - Timeout in seconds
     */
    function setNotificationTimeout(seconds) {
        const ms = Math.trunc(Number(seconds) * 1000);
        if (isNaN(ms) || ms < 0) return;
        notificationTimeout.value = ms;
        configRepository.setString('VRCX_notificationTimeout', ms.toString());
        vrStore.updateVRConfigVars();
    }

    function promptNotificationTimeout() {
        modalStore
            .prompt({
                title: t('prompt.notification_timeout.header'),
                description: t('prompt.notification_timeout.description'),
                confirmText: t('prompt.notification_timeout.ok'),
                cancelText: t('prompt.notification_timeout.cancel'),
                inputValue: String(notificationTimeout.value / 1000),
                pattern: /\d+$/,
                errorMessage: t('prompt.notification_timeout.input_error')
            })
            .then(async ({ ok, value }) => {
                if (!ok) return;
                if (value && !isNaN(Number(value))) {
                    notificationTimeout.value = Math.trunc(Number(value) * 1000);
                    await configRepository.setString('VRCX_notificationTimeout', notificationTimeout.value.toString());
                    vrStore.updateVRConfigVars();
                }
            })
            .catch(() => {});
    }

    return {
        overlayToast,
        openVR,
        overlayNotifications,
        xsNotifications,
        ovrtHudNotifications,
        ovrtWristNotifications,
        imageNotifications,
        desktopToast,
        afkDesktopToast,
        notificationAlarmSound,
        notificationAlarmVolume,
        notificationAlarmRepeat,
        isNotificationAlarmPlaying,
        notificationTTS,
        notificationTTSNickName,
        inventoryBundleNotifications,
        freeStoreItemNotifications,
        sharedFeedFilters,
        isTestTTSVisible,
        notificationTTSVoice,
        TTSvoices,
        notificationTTSTest,
        notificationPosition,
        notificationTimeout,

        setOverlayToast,
        setOpenVR,
        setOverlayNotifications,
        setXsNotifications,
        setOvrtHudNotifications,
        setOvrtWristNotifications,
        setImageNotifications,
        setDesktopToast,
        setAfkDesktopToast,
        browseNotificationAlarmSound,
        clearNotificationAlarmSound,
        playNotificationAlarm,
        stopNotificationAlarm,
        setNotificationAlarmVolume,
        setNotificationAlarmRepeat,
        setNotificationTTS,
        setNotificationTTSNickName,
        setInventoryBundleNotifications,
        setFreeStoreItemNotifications,
        getTTSVoiceName,
        changeTTSVoice,
        saveNotificationTTS,
        testNotificationTTS,
        speak,
        changeNotificationPosition,
        setNotificationTimeout,
        promptNotificationTimeout
    };
});

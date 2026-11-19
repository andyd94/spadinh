// Helpers shared by the Discogs and YouTube content scripts; listed first in each manifest entry.

const SPADINH_TOAST_ID = "spadinh-toast";
const SPADINH_TOAST_MS = 2500;
const SPADINH_TOAST_MAX_MS = 12000;
const SPADINH_TOAST_PENDING_MS = 150000;

let spadinhToastTimer = null;

// Same rule as dinhscogvery's keymap: a key does nothing while the user is typing somewhere.
function spadinhIsTypingTarget(target) {
    if (!(target instanceof HTMLElement)) {
        return false;
    }

    const tag = target.tagName.toLowerCase();

    return tag === "input" || tag === "textarea" || tag === "select" || target.isContentEditable;
}

function spadinhShowToast(text) {
    let toast = document.getElementById(SPADINH_TOAST_ID);

    if (!toast) {
        toast = document.createElement("div");
        toast.id = SPADINH_TOAST_ID;
        toast.style.cssText = [
            "position: fixed",
            "right: 16px",
            "bottom: 16px",
            "z-index: 2147483647",
            "padding: 10px 14px",
            "border-radius: 8px",
            "background: #2d3748",
            "color: #e2e8f0",
            "font: 600 13px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
            "box-shadow: 0 4px 12px rgba(0, 0, 0, 0.4)",
            "transition: opacity 0.2s ease",
            "max-width: min(560px, calc(100vw - 32px))",
            "overflow-wrap: anywhere",
            "pointer-events: none"
        ].join("; ");
    }

    // In fullscreen only the fullscreen element's own subtree is drawn, so the toast has to sit
    // inside it to be seen; back on the body otherwise.
    const home = document.fullscreenElement || document.body;

    if (toast.parentElement !== home) {
        home.appendChild(toast);
    }

    toast.textContent = text;
    toast.style.opacity = "1";

    clearTimeout(spadinhToastTimer);
    spadinhToastTimer = setTimeout(() => { toast.style.opacity = "0"; }, spadinhToastDuration(text));
}

// Long enough to read: a download result names a file and runs to a couple of lines. A toast
// ending in "…" is work in progress (a download can take minutes) and stays up
// until its result replaces it.
function spadinhToastDuration(text) {
    if (/…$/.test(text)) {
        return SPADINH_TOAST_PENDING_MS;
    }

    return Math.min(SPADINH_TOAST_MAX_MS, Math.max(SPADINH_TOAST_MS, text.length * 70));
}

// Upload-title noise that isn't part of the track name. Deliberately narrow: "(Original Mix)",
// "(Remix)", "(Dub)" and the like *are* the track name and must survive.
const SPADINH_TITLE_NOISE = /\s*[(\[](?:official(?:\s+(?:music|lyric))?(?:\s+(?:video|audio))?|lyrics?\s+video|visuali[sz]er|hd|hq|4k|1080p|720p)[)\]]/gi;

// Square-bracketed tags are labels ("[Megaphone Records]"), catalogue numbers, years and quality
// flags - never the track name - except the odd upload that brackets its mix name instead.
const SPADINH_BRACKET_TAG = /\s*\[[^\]]*\]/g;
const SPADINH_MIX_WORDS = /\b(?:mix|remix|dub|edit|re-?edit|version|instrumental|vocal|bootleg|rework|vip|refix|flip|cut|acapella|extended|radio|club|original)\b/i;

// Round brackets naming the label rather than a mix: "(Megaphone Records)", "(Hotflush Recordings)".
const SPADINH_LABEL_PARENS = /\s*\((?:[^()]*\s)?(?:records|recordings|recs?\.?|music|label)\)/gi;

// A catalogue number in round brackets - "(MEGA004)", "(DUMB_004)", "(spork 03)", "(TSR-003LP)" -
// or a year. Letters then two to five digits, so "(Part 2)" and "(Vol 1)" aren't caught; the
// named words are excluded outright in case of "(Vol 10)".
const SPADINH_CATALOGUE_PARENS = /\s*\((?!(?:part|pt|vol|volume|disc|disk|side|cd|take|no|track|ep|lp)\b)(?:[A-Za-z]{1,8}[-_ ]?\d{2,5}[A-Za-z]{0,2}|(?:19|20)\d{2})\)/gi;

// Direction marks and zero-width characters. Titles pasted from Discogs carry them ("Djenga \u200e-
// December's News" has one hidden in front of the dash), and the dash then doesn't read as " - ".
const SPADINH_INVISIBLE = /[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]/g;

// "Artist - Track | 2009", "Artist - Track | Label": a pipe sets the tune apart from notes about
// it. The first part that reads as "artist - track" is the tune; with none, the first part is.
const SPADINH_PIPE = /\s*[|｜]\s*/;

// "artist - track" straight from the title when it already has that shape, which is the norm for
// record rips; otherwise `artist` (a channel name, or the Discogs release artist) stands in.
// Discogs writes its dashes as en dashes (–); they come out as plain hyphens so the query reads
// the way anyone would type it.
function spadinhSearchQuery(title, artist) {
    const cleaned = spadinhDropReleaseTail((title || "")
        .replace(SPADINH_INVISIBLE, "")
        .split(SPADINH_PIPE).reduce((kept, part) => (/\s[-–—]\s/.test(kept) ? kept : (/\s[-–—]\s/.test(part) ? part : kept)))
        .replace(SPADINH_TITLE_NOISE, " ")
        .replace(SPADINH_BRACKET_TAG, (tag) => (SPADINH_MIX_WORDS.test(tag) ? tag : " "))
        .replace(SPADINH_LABEL_PARENS, " ")
        .replace(SPADINH_CATALOGUE_PARENS, " ")
        .replace(/[–—]/g, "-")
        .replace(/\s+/g, " ")
        .trim());

    if (!cleaned) {
        return "";
    }

    if (/\s-\s/.test(cleaned) || !artist) {
        return cleaned;
    }

    return artist + " - " + cleaned;
}

// "Artist - Track - Release name - Label 015" is how whole-record uploads are titled: everything
// after the track is the record it's on. Only the first two parts are the tune, plus any later one
// that names a mix ("Artist - Track - Dub Mix"); the rest would be searched for as part of the
// track name and match nothing.
function spadinhDropReleaseTail(cleaned) {
    const parts = cleaned.split(/\s+-\s+/);

    if (parts.length < 3) {
        return cleaned;
    }

    return parts.filter((part, index) => index < 2 || SPADINH_MIX_WORDS.test(part)).join(" - ");
}

// An artist name fit to put in front of a track, or "" when it names no one: Discogs credits
// compilations to "Various", YouTube's auto-generated channels to "Various Artists".
function spadinhArtistOrNone(name) {
    const trimmed = (name || "").trim();

    return /^various(\s+artists)?$/i.test(trimmed) ? "" : trimmed;
}

// Highlighted text as a search: whitespace collapsed (a selection can span table cells and
// lines), a leading Discogs track position like "A2 " dropped, and Discogs' "(2)" disambiguator
// taken off an artist name. Digits-only positions are left alone - "808 State" is an artist, not
// a position.
function spadinhSelectionTerms(text) {
    return (text || "")
        .replace(/\s+/g, " ")
        .trim()
        .replace(/^[A-Za-z]\d{1,2}\s+(?=\S)/, "")
        .replace(/ \(\d+\)(?= [-–—] |$)/g, "");
}

// Sends a request to the service worker. Progress and outcomes arrive separately as
// `spadinhToast` messages (shown by the top-level page script); only a refusal is shown from here.
function spadinhSend(message) {
    chrome.runtime.sendMessage(message, (response) => {
        if (chrome.runtime.lastError || !response) {
            spadinhShowToast("spadinh: no reply from the extension - try reloading it");
            return;
        }

        if (!response.ok) {
            spadinhShowToast(response.text);
        }
    });
}

function spadinhRequestYtLike(videoId) {
    spadinhSend({ action: "ytLike", videoId: videoId });
}

// `d`: the video into the Downloads playlist on YouTube (see background.js, `ytSave`).
function spadinhRequestYtSave(videoId) {
    spadinhSend({ action: "ytSave", videoId: videoId });
}

// Shift+D and nothing else held. With Shift down the key reports as "D" (or "d" with Caps Lock
// on, hence the physical key), so the lowercase keymaps never see it; the handlers check this
// before they rule out Shift.
function spadinhIsDownloadChord(event) {
    return (event.code === "KeyD" || event.key === "D") && event.shiftKey &&
        !event.metaKey && !event.ctrlKey && !event.altKey;
}

// Same "artist - track" query as `s`, handed to Downloadinh to download instead of googled (see background.js).
function spadinhRequestDownload(title, artist) {
    spadinhSend({ action: "downloadTrack", title: title, artist: artist });
}

// Where Downloadinh answers when no address is set: this computer.
const SPADINH_DOWNLOADINH_LOCAL_URL = "http://127.0.0.1:5031";

// The "Downloadinh address" setting as a base address to fetch from: trimmed, http:// when no
// scheme was typed, :5031 when no port was (an https:// address keeps its own port), no trailing
// slash. "" for nothing typed, null for something that isn't an address.
function spadinhNormaliseDownloadinhUrl(value) {
    const typed = (value || "").trim();

    if (!typed) {
        return "";
    }

    const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(typed);

    try {
        const url = new URL(hasScheme ? typed : "http://" + typed);

        if ((url.protocol !== "http:" && url.protocol !== "https:") || !url.hostname) {
            return null;
        }

        // A typed ":80" is kept: URL drops a scheme's default port, so the text is asked instead.
        if (url.protocol === "http:" && !url.port && !/:\d+$/.test(typed.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "").split(/[\/?#]/)[0])) {
            url.port = "5031";
        }

        return (url.origin + url.pathname).replace(/\/+$/, "");
    } catch (error) {
        return null;
    }
}

// The playlist `d` saves to, matched by name (any case); created private on first use.
const YT_DOWNLOADS_PLAYLIST = "Downloads";

// The toast for a save, from whichever frame did it; the service worker words it too.
function ytSaveResultText(result, title) {
    const what = title ? ": " + title : "";

    if (result === "already") {
        return "already in " + YT_DOWNLOADS_PLAYLIST + what;
    }

    if (result === "created") {
        return "made a private " + YT_DOWNLOADS_PLAYLIST + " playlist and added" + what;
    }

    return "added to " + YT_DOWNLOADS_PLAYLIST + what;
}

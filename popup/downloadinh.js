// The "Downloadinh address" field: where Shift+D sends tunes (see scripts/background.js). Kept in
// chrome.storage.local, so it's this machine's setting only. Empty means this computer.

document.addEventListener("DOMContentLoaded", () => {
    const input = document.getElementById("downloadinh-url");
    const hint = document.getElementById("downloadinh-hint");
    const hintText = hint.textContent;

    input.placeholder = SPADINH_DOWNLOADINH_LOCAL_URL;

    chrome.storage.local.get(["downloadinhUrl"]).then((result) => {
        input.value = result.downloadinhUrl || "";
    });

    // Saved as it's typed, since a popup can close without a blur; tidied in the field on leaving
    // it. Something that isn't an address is not saved, and the hint says so.
    input.addEventListener("input", () => {
        const url = spadinhNormaliseDownloadinhUrl(input.value);

        hint.textContent = url === null ? "That isn't an address - not saved." : hintText;

        if (url !== null) {
            chrome.storage.local.set({ downloadinhUrl: url });
        }
    });

    input.addEventListener("change", () => {
        const url = spadinhNormaliseDownloadinhUrl(input.value);

        if (url !== null) {
            input.value = url;
        }
    });
});

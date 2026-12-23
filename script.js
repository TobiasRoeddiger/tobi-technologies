const menu = document.querySelector(".menu-toggle");
const header = document.querySelector(".site-header");
const mobile = window.matchMedia("(max-width: 720px)");

function setMenu(open) {
  menu.setAttribute("aria-expanded", String(open));
}

menu.hidden = false;
menu.addEventListener("click", () => setMenu(menu.getAttribute("aria-expanded") !== "true"));
document.addEventListener("click", event => {
  if (!menu.contains(event.target)) setMenu(false);
});
header.addEventListener("focusout", event => {
  if (event.relatedTarget && !header.contains(event.relatedTarget)) setMenu(false);
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && menu.getAttribute("aria-expanded") === "true") {
    setMenu(false);
    menu.focus();
  }
});
mobile.addEventListener("change", () => setMenu(false));

const imprint = document.querySelector("#imprint");
imprint.addEventListener("toggle", () => {
  if (imprint.open) imprint.scrollIntoView({ block: "nearest" });
});

const dialog = document.querySelector("dialog");
if (dialog.showModal) {
  for (const link of document.querySelectorAll("[data-call]")) {
    link.setAttribute("aria-haspopup", "dialog");
    link.addEventListener("click", event => {
      event.preventDefault();
      dialog.showModal();
    });
  }
  dialog.addEventListener("click", event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) {
      dialog.close();
    }
  });
}

if (navigator.clipboard?.writeText) {
  for (const button of document.querySelectorAll(".copy")) {
    const email = button.previousElementSibling;
    const status = button.nextElementSibling;
    let timer;
    button.hidden = false;
    button.addEventListener("click", async () => {
      clearTimeout(timer);
      try {
        await navigator.clipboard.writeText(email.textContent);
        status.textContent = "Address copied";
      } catch {
        const selection = window.getSelection();
        selection.selectAllChildren(email);
        status.textContent = "Select Copy to copy the address";
      }
      timer = setTimeout(() => { status.textContent = ""; }, 3000);
    });
  }
}

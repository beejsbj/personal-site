// Added for the demo: a checkbox sets [data-loading] on the sample forms. The effect itself is pure CSS.
const forms = document.querySelectorAll("[data-demo]");
document.getElementById("loading").addEventListener("change", (e) => {
  for (const form of forms) form.toggleAttribute("data-loading", e.target.checked);
});

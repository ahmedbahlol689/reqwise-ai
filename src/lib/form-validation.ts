import type { FormEvent } from "react";

// Let the browser keep its validation and focus behavior, using the app's language.
export function localizeInvalidField(event:FormEvent) {
  const field=event.target;
  if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)) return;
  const ar=document.documentElement.lang==="ar";
  const state=field.validity;
  if(state.valueMissing) field.setCustomValidity(ar?"هذا الحقل مطلوب.":"This field is required.");
  else if(state.typeMismatch && field.type==="email") field.setCustomValidity(ar?"أدخل عنوان بريد إلكتروني صالحًا.":"Enter a valid email address.");
  else if(state.tooShort) field.setCustomValidity(ar?`أدخل ${field.minLength} أحرف على الأقل.`:`Enter at least ${field.minLength} characters.`);
  else if(state.tooLong) field.setCustomValidity(ar?`الحد الأقصى ${field.maxLength} حرفًا.`:`Enter at most ${field.maxLength} characters.`);
}
export function clearFieldValidity(event:FormEvent) {
  const field=event.target;
  if(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) field.setCustomValidity("");
}

// @vitest-environment jsdom
import type {FormEvent} from "react";
import {expect,it} from "vitest";
import {localizeInvalidField,clearFieldValidity} from "./form-validation";
it.each([["ar","هذا الحقل مطلوب."],["en","This field is required."]])("localizes native validation in %s and clears it after input",(lang,message)=>{
  document.documentElement.lang=lang;
  const input=document.createElement("input");input.required=true;
  const event={target:input} as unknown as FormEvent;
  localizeInvalidField(event);expect(input.validationMessage).toBe(message);
  input.value="Sample";clearFieldValidity(event);expect(input.checkValidity()).toBe(true);
});

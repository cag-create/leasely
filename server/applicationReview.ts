import {generateObject} from "ai";
import {createOpenAI} from "@ai-sdk/openai";
import {z} from "zod";
import {updateApplicationAiScreening} from "./db";

type Form = Partial<Record<"applicantPhone"|"employerPhone"|"currentLandlordPhone"|"emergencyContactPhone"|"signatureDataUrl"|"monthlyIncome"|"currentRent",string|null>>;
export function consistencyChecks(app:Form){
  const checks:string[]=[];
  const phone=(value?:string|null)=>value?.replace(/\D/g,"").replace(/^1(?=\d{10}$)/,"");
  const numbers=[["applicant",phone(app.applicantPhone)],["employer",phone(app.employerPhone)],["landlord",phone(app.currentLandlordPhone)],["emergency contact",phone(app.emergencyContactPhone)]];
  for(const [index,[label,value]] of Array.from(numbers.entries())){
    if(!value && index<3)checks.push("No phone supplied for "+label+".");
    if(!value)continue;
    if(value.length<7||/^(\d)\1+$/.test(value))checks.push("Check phone format for "+label+".");
    for(const [other,n] of numbers.slice(0,index))if(value===n)checks.push("Same phone listed for "+other+" and "+label+".");
  }
  if(!app.signatureDataUrl)checks.push("Application signature missing.");
  for(const [label,value] of [["monthly income",app.monthlyIncome],["current rent",app.currentRent]]){
    if(value&&!/^\$?\s*\d+(,\d{3})*(\.\d{1,2})?$/.test(value.trim()))checks.push("Confirm amount format for "+label+".");
  }
  return checks;
}
export async function reviewSubmission(id:number,owner:number,form:Form){
  const checks=consistencyChecks(form);
  let questions:string[]=[];
  if(process.env.OPENAI_API_KEY){
    try{
      const result=await generateObject({
        model:createOpenAI({apiKey:process.env.OPENAI_API_KEY})("gpt-4o-mini"),
        schema:z.object({questions:z.array(z.string())}),
        prompt:"Write up to three brief, neutral verification questions for a landlord about these form checks. If none, suggest verifying reference contacts independently. No conclusions, personal traits, recommendations, risk ratings or assumptions. "+JSON.stringify(checks),
        maxRetries:0,abortSignal:AbortSignal.timeout(8000)
      });
      questions=result.object.questions.slice(0,3);
    }catch{console.warn("AI follow-up unavailable, preserving local checks",id)}
  }
  const result={kind:"consistency",checks,questions};
  await updateApplicationAiScreening(id,owner,result);
  return result;
}

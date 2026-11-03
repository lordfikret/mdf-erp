// Explicit user approval required. Link ONLY the dedicated Gemini API project
// to the already-used ERP billing account; never create or replace an account.
const fs=require('node:fs');
const {google}=require('googleapis');
const cli=require('/Users/fikretimurge/.npm/_npx/ba4f1959e38407b5/node_modules/firebase-tools/lib/auth.js');
async function main(){
  const apply=process.argv.includes('--apply');
  if(apply&&!process.argv.includes('--approved-use-existing-erp-billing'))throw Error('Explicit approval flag required.');
  const account=cli.getAllAccounts().find(a=>a.user.email==='fikret.imurge@medefence.net');if(!account)throw Error('Expected account unavailable.');
  const token=await cli.getAccessToken(account.tokens.refresh_token,['https://www.googleapis.com/auth/cloud-platform']);
  const auth=new google.auth.OAuth2();auth.setCredentials({access_token:token.access_token});
  const billing=google.cloudbilling({version:'v1',auth});
  const target='gen-lang-client-0361926458';
  const project=await google.cloudresourcemanager({version:'v1',auth}).projects.get({projectId:target});
  if(project.data.projectNumber!=='1061507049424'||project.data.name!=='Gemini API')throw Error('Unexpected target project.');
  const [erp,before]=await Promise.all([billing.projects.getBillingInfo({name:'projects/retim-takip'}),billing.projects.getBillingInfo({name:'projects/'+target})]);
  if(!erp.data.billingEnabled||!erp.data.billingAccountName)throw Error('ERP billing account unavailable.');
  const accountInfo=await billing.billingAccounts.get({name:erp.data.billingAccountName});
  if(!accountInfo.data.open)throw Error('Existing billing account is closed.');
  if(before.data.billingEnabled&&before.data.billingAccountName!==erp.data.billingAccountName)throw Error('Target already uses another account; no changes made.');
  if(!apply){console.log(JSON.stringify({targetProject:target,billingEnabled:before.data.billingEnabled===true,existingErpAccountAvailable:true,changed:false}));return;}
  const directory=fs.mkdtempSync('/Users/fikretimurge/Downloads/MEDEF-ERP-Yedekler/gemini-billing-');fs.chmodSync(directory,0o700);
  fs.writeFileSync(directory+'/before.json',JSON.stringify({targetProject:project.data,billing:before.data,approvedAccount:erp.data.billingAccountName,at:new Date().toISOString()},null,2),{mode:0o600,flag:'wx'});
  if(!before.data.billingEnabled)await billing.projects.updateBillingInfo({name:'projects/'+target,requestBody:{billingAccountName:erp.data.billingAccountName}});
  const after=await billing.projects.getBillingInfo({name:'projects/'+target});
  if(!after.data.billingEnabled||after.data.billingAccountName!==erp.data.billingAccountName)throw Error('Billing activation not verified.');
  fs.writeFileSync(directory+'/after.json',JSON.stringify({billing:after.data,at:new Date().toISOString()},null,2),{mode:0o600,flag:'wx'});
  console.log(JSON.stringify({targetProject:target,billingEnabled:true,usesExistingErpAccount:true,newAccountCreated:false,backup:directory}));
}
main().catch(error=>{console.error(JSON.stringify({error:'Billing setup could not complete',status:typeof error.code==='number'?error.code:null}));process.exitCode=1;});

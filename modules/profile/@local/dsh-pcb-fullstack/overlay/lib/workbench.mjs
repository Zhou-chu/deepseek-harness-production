import { stat } from 'node:fs/promises';
import os from 'node:os';

/** Read-only presence checks: no process launch, licensed application or hardware operation. */
export async function inspectProject(project = {}) {
  const tools = {};
  for (const [name, entry] of Object.entries(project.tools ?? {})) {
    if (!entry || typeof entry.path !== 'string') {
      tools[name] = {status:'unconfigured',executed:false,licensed:null};continue;
    }
    let exists=false;
    try {exists=(await stat(entry.path)).isFile();} catch(e) {
      if (!['ENOENT','ENOTDIR'].includes(e.code)) {
        tools[name]={status:'unreadable',executed:false,licensed:null,code:e.code};continue;
      }
    }
    tools[name]={status:exists?'present-unverified':'missing',executed:false,licensed:null,path:entry.path};
  }
  return {host:os.hostname(),platform:os.platform(),safeReadOnly:true,
    memory:{freePhysicalBytes:os.freemem(),totalPhysicalBytes:os.totalmem(),commitAvailableBytes:null},
    tools,limits:project.resourceLimits??{},
    note:'文件存在不证明连接、许可、原生引擎身份或本次求解。提交内存需使用主机原生计数器另核。'};
}

/** Conservative metadata precheck, never a replacement for native-log/certificate acceptance. */
export function assessEvidence(evidence, expected) {
  const reasons=[];
  if (!expected?.sourceHash || evidence.sourceHash!==expected.sourceHash) reasons.push('source-mismatch');
  if (evidence.exitCode!==0) reasons.push('nonzero-or-unverified-exit');
  let scope=evidence.kind;
  if(evidence.kind==='field') {
    if(evidence.converged!==true) reasons.push('convergence-unverified');
    if(evidence.nativeLogsVerified!==true) reasons.push('native-logs-unverified');
    scope='source-bound-field';
  } else if(evidence.kind==='circuit') {
    if(!expected?.modelHash || evidence.modelHash!==expected.modelHash) reasons.push('model-mismatch');
    if(evidence.gatePassed!==true) reasons.push('project-gates-unverified');
    scope='conditional-circuit';
  } else if(evidence.kind==='manufacturing') {
    if(evidence.warnings!==0 || evidence.errors!==0) reasons.push('manufacturing-issues');
  } else reasons.push('unsupported-evidence-kind');
  return {usable:reasons.length===0,reasons,scope,performanceQualified:false,
    limitation:'仅元数据预检；实际日志、来源、模型边界、物理误差与制造/实测资格需按项目独立核验。'};
}

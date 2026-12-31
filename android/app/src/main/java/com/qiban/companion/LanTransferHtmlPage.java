package com.qiban.companion;

import java.nio.charset.StandardCharsets;

/**
 * Pure-JVM (zero {@code android.*}) zero-CDN single-page LAN upload interface served on {@code GET /}.
 */
final class LanTransferHtmlPage {
    private LanTransferHtmlPage() {}

    private static final String HTML = """
            <!doctype html>
            <html lang="zh-CN">
            <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width,initial-scale=1">
            <title>栖伴 · 局域网安全快传</title>
            <style>
            :root{--bg:#131218;--card:#1c1b24;--line:#2e2c3b;--ink:#f4f1ea;--muted:#a49fb3;--acc:#dfc191;--acc-ink:#181410;--ok:#34d399;--err:#f87171}
            @media (prefers-color-scheme:light){:root{--bg:#f6f1e8;--card:#fffdf9;--line:#e4dacb;--ink:#231f1b;--muted:#6f665a;--acc:#7c5b2f;--acc-ink:#fffdf9;--ok:#059669;--err:#dc2626}}
            *{box-sizing:border-box}
            body{margin:0;padding:24px 16px 48px;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC",sans-serif;background:var(--bg);color:var(--ink)}
            .wrap{max-width:680px;margin:0 auto;display:flex;flex-direction:column;gap:16px}
            .card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:18px}
            h1{margin:0 0 6px;font-size:20px}
            .sub{margin:0;font-size:13px;color:var(--muted);line-height:1.5}
            .row{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:12px}
            input[type="text"],input[type="password"]{flex:1;min-width:160px;padding:10px 12px;border-radius:10px;border:1px solid var(--line);background:var(--bg);color:var(--ink);font-size:15px}
            .pin-input{max-width:190px;letter-spacing:4px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:18px;font-weight:700;text-align:center}
            .btn{padding:10px 16px;border-radius:10px;border:1px solid var(--line);background:var(--bg);color:var(--ink);font-size:14px;font-weight:600;cursor:pointer}
            .btn-primary{background:var(--acc);color:var(--acc-ink);border-color:transparent}
            .btn:disabled{opacity:.5;cursor:not-allowed}
            .seg{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px}
            .seg button{padding:12px 10px;border-radius:12px;border:1px solid var(--line);background:var(--bg);color:var(--ink);text-align:left;cursor:pointer}
            .seg button.active{border-color:var(--acc);box-shadow:0 0 0 1px var(--acc) inset}
            .seg strong{display:block;font-size:14px;margin-bottom:3px}
            .seg span{display:block;font-size:12px;color:var(--muted)}
            .drop{margin-top:14px;border:2px dashed var(--line);border-radius:14px;padding:28px 16px;text-align:center;cursor:pointer}
            .drop.over{border-color:var(--acc)}
            .drop strong{display:block;font-size:15px;margin-bottom:6px}
            .drop span{display:block;font-size:12.5px;color:var(--muted)}
            .badge{display:inline-block;padding:3px 9px;border-radius:999px;font-size:12px;border:1px solid var(--line);color:var(--muted)}
            .badge.ok{color:var(--ok);border-color:var(--ok)}
            .badge.err{color:var(--err);border-color:var(--err)}
            .list{display:flex;flex-direction:column;gap:8px;margin-top:12px}
            .item{border:1px solid var(--line);border-radius:12px;padding:10px 12px;background:var(--bg)}
            .item-top{display:flex;justify-content:space-between;gap:8px;font-size:13.5px;font-weight:600}
            .item-meta{font-size:12px;color:var(--muted);margin-top:4px}
            .bar-bg{height:6px;border-radius:999px;background:var(--line);overflow:hidden;margin-top:8px}
            .bar-fill{height:100%;width:0%;background:var(--acc)}
            .err-txt{color:var(--err)}
            .ok-txt{color:var(--ok)}
            </style>
            </head>
            <body>
            <div class="wrap">
              <div class="card">
                <h1>栖伴 · 局域网安全快传</h1>
                <p class="sub">仅在当前局域网临时端口运行，15 分钟空闲自动关闭。所有文件均经流式校验写入，收件箱离线包需在手机端手动点击导入，绝不静默覆盖本机数据。</p>
                <div class="row">
                  <input id="pin" class="pin-input" type="text" inputmode="numeric" maxlength="6" placeholder="6位PIN">
                  <button id="btn-verify" class="btn btn-primary" type="button">验证 PIN</button>
                  <span id="pin-state" class="badge">待验证手机 PIN</span>
                </div>
              </div>
              <div class="card">
                <div style="font-size:14px;font-weight:600">选择上传目标</div>
                <div class="seg">
                  <button id="tab-kb" class="active" type="button">
                    <strong>导入知识库（直传分章）</strong>
                    <span>.txt / .md / .docx / .zip / .pdf（≤ 32 MiB）</span>
                  </button>
                  <button id="tab-inbox" type="button">
                    <strong>传到手机收件箱（离线包 / 备份）</strong>
                    <span>.qbackup / .qchat ≤ 64 MiB；语音/立绘/3D/动作/牌桌 ≤ 512 MiB</span>
                  </button>
                </div>
                <div id="kb-folder-row" class="row">
                  <input id="kb-folder" type="text" maxlength="60" placeholder="可选：知识库文件夹名称（留空自动使用文件名）">
                </div>
                <div id="drop-zone" class="drop">
                  <input id="file-input" type="file" multiple hidden>
                  <strong>拖拽文件到此处，或点击选择多个文件</strong>
                  <span id="accept-hint">当前目标：知识库直传（.txt / .md / .docx / .zip / .pdf）</span>
                </div>
                <div id="queue" class="list"></div>
              </div>
            </div>
            <script>
            (function(){
              var target='kb',uploading=false,pending=[];
              var pinEl=document.getElementById('pin'),pinState=document.getElementById('pin-state');
              var btnVerify=document.getElementById('btn-verify'),tabKb=document.getElementById('tab-kb'),tabInbox=document.getElementById('tab-inbox');
              var kbRow=document.getElementById('kb-folder-row'),kbFolder=document.getElementById('kb-folder');
              var drop=document.getElementById('drop-zone'),fileInput=document.getElementById('file-input');
              var acceptHint=document.getElementById('accept-hint'),queueEl=document.getElementById('queue');
              function fmtBytes(n){if(n<1024)return n+' B';if(n<1048576)return (n/1024).toFixed(1)+' KB';return (n/1048576).toFixed(2)+' MB';}
              function setPinBadge(txt,cls){pinState.textContent=txt;pinState.className='badge'+(cls?' '+cls:'');}
              function setTarget(next){
                target=next;
                tabKb.className=next==='kb'?'active':'';
                tabInbox.className=next==='inbox'?'active':'';
                kbRow.style.display=next==='kb'?'flex':'none';
                acceptHint.textContent=next==='kb'?'当前目标：知识库直传（.txt / .md / .docx / .zip / .pdf，单文件 ≤ 32 MiB）':'当前目标：手机收件箱（.qbackup / .qchat / .qvoice / .snowbreak / .qstage / .qmotion / .qcards）';
              }
              tabKb.onclick=function(){setTarget('kb');};
              tabInbox.onclick=function(){setTarget('inbox');};
              function verifyPin(){
                var pin=pinEl.value.trim();
                if(!/^[0-9]{6}$/.test(pin)){setPinBadge('请输入 6 位数字 PIN','err');return;}
                btnVerify.disabled=true;setPinBadge('正在校验…','');
                var xhr=new XMLHttpRequest();
                xhr.open('GET','/api/ping',true);
                xhr.setRequestHeader('X-Qiban-Pin',pin);
                xhr.onload=function(){
                  btnVerify.disabled=false;
                  var data={};try{data=JSON.parse(xhr.responseText||'{}');}catch(e){}
                  if(xhr.status===200&&data.ok){setPinBadge('PIN 已验证，可开始传输','ok');}
                  else{setPinBadge(data.error||('校验失败 HTTP '+xhr.status),'err');}
                };
                xhr.onerror=function(){btnVerify.disabled=false;setPinBadge('无法连接手机服务','err');};
                xhr.send();
              }
              btnVerify.onclick=verifyPin;
              function addFiles(files){
                if(!files||!files.length)return;
                for(var i=0;i<files.length;i++){
                  var f=files[i],row=document.createElement('div');
                  row.className='item';
                  row.innerHTML='<div class="item-top"><span class="name"></span><span class="pct">等待中</span></div><div class="item-meta"></div><div class="bar-bg"><div class="bar-fill"></div></div>';
                  row.querySelector('.name').textContent=f.name+' ('+fmtBytes(f.size)+')';
                  row.querySelector('.item-meta').textContent=target==='kb'?'目标：知识库直传':'目标：手机收件箱';
                  queueEl.insertBefore(row,queueEl.firstChild);
                  pending.push({file:f,target:target,folder:kbFolder.value.trim(),row:row});
                }
                pump();
              }
              function pump(){
                if(uploading||!pending.length)return;
                var pin=pinEl.value.trim();
                if(!/^[0-9]{6}$/.test(pin)){setPinBadge('请先输入 6 位数字 PIN','err');pending.length=0;return;}
                uploading=true;
                var job=pending.shift();
                var pctEl=job.row.querySelector('.pct'),metaEl=job.row.querySelector('.item-meta'),barEl=job.row.querySelector('.bar-fill');
                var xhr=new XMLHttpRequest();
                xhr.open('POST','/api/upload',true);
                xhr.setRequestHeader('X-Qiban-Pin',pin);
                xhr.setRequestHeader('X-Upload-Target',job.target);
                xhr.setRequestHeader('X-File-Name',encodeURIComponent(job.file.name));
                if(job.target==='kb'&&job.folder)xhr.setRequestHeader('X-Kb-Folder',encodeURIComponent(job.folder));
                xhr.upload.onprogress=function(ev){
                  if(ev.lengthComputable&&ev.total>0){
                    var p=Math.min(100,Math.round(ev.loaded*100/ev.total));
                    pctEl.textContent=p+'%';barEl.style.width=p+'%';
                  }
                };
                xhr.onload=function(){
                  var data={};try{data=JSON.parse(xhr.responseText||'{}');}catch(e){}
                  if(xhr.status===200&&data.ok){
                    barEl.style.width='100%';pctEl.textContent='已完成';pctEl.className='pct ok-txt';
                    if(data.target==='kb'&&data.folder){
                      metaEl.textContent='已入知识库《'+data.folder.name+'》（'+(data.folder.chapterCount||0)+' 章 / '+(data.folder.totalChars||0)+' 字）';
                    }else{
                      metaEl.textContent='已送达手机收件箱，请在手机 App 内点击「导入 / 恢复」';
                    }
                  }else{
                    pctEl.textContent='失败 ('+xhr.status+')';pctEl.className='pct err-txt';
                    metaEl.textContent=data.error||('上传失败 HTTP '+xhr.status);
                  }
                  uploading=false;pump();
                };
                xhr.onerror=function(){pctEl.textContent='连接中断';pctEl.className='pct err-txt';metaEl.textContent='网络中断或服务已关闭';uploading=false;pump();};
                xhr.send(job.file);
              }
              drop.onclick=function(){fileInput.click();};
              fileInput.onchange=function(e){addFiles(e.target.files);fileInput.value='';};
              drop.ondragover=function(e){e.preventDefault();drop.classList.add('over');};
              drop.ondragleave=function(){drop.classList.remove('over');};
              drop.ondrop=function(e){e.preventDefault();drop.classList.remove('over');addFiles(e.dataTransfer&&e.dataTransfer.files);};
            })();
            </script>
            </body>
            </html>
            """;

    static final byte[] HTML_BYTES = HTML.getBytes(StandardCharsets.UTF_8);
}

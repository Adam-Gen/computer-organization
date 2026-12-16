"""Offline browser regression checks. Requires Chrome and Python websockets."""
import asyncio
import json
import os
from pathlib import Path
import subprocess
import tempfile
import time
import urllib.request
import base64

import websockets

ROOT = Path(__file__).resolve().parents[1]
CHROME = Path(os.environ.get('PROGRAMFILES', r'C:\Program Files')) / 'Google/Chrome/Application/chrome.exe'


async def verify(url):
    async with websockets.connect(url, max_size=8_000_000) as socket:
        sequence = 0

        async def command(method, **params):
            nonlocal sequence
            sequence += 1
            await socket.send(json.dumps({'id': sequence, 'method': method, 'params': params}))
            while True:
                message = json.loads(await socket.recv())
                if message.get('id') == sequence:
                    assert 'error' not in message, message
                    return message.get('result', {})

        async def evaluate(expression):
            result = await command('Runtime.evaluate', expression=expression, returnByValue=True, awaitPromise=True)
            assert 'exceptionDetails' not in result, result
            return result.get('result', {}).get('value')

        async def check(expression, description):
            assert await evaluate(expression), description
            print('PASS', description)

        async def key(name, code, modifiers=0):
            for kind in ['keyDown', 'keyUp']:
                await command('Input.dispatchKeyEvent', type=kind, key=name, code=name,
                              windowsVirtualKeyCode=code, modifiers=modifiers)
            await asyncio.sleep(.1)

        async def click(selector):
            await evaluate(f'(()=>{{const element=document.querySelector({json.dumps(selector)});element.focus();element.click();}})()')
            await asyncio.sleep(.45)

        async def select(selector, value):
            await evaluate(f"(()=>{{const s=document.querySelector({json.dumps(selector)});s.value={json.dumps(value)};s.dispatchEvent(new Event('change'));}})()")

        await command('Page.enable')
        await command('Page.addScriptToEvaluateOnNewDocument', source="window.qaErrors=[];addEventListener('error',e=>qaErrors.push(e.message));addEventListener('unhandledrejection',e=>qaErrors.push(String(e.reason)));")
        site = ROOT / 'web/index.html'
        if not site.exists():
            site = ROOT / 'index.html'
        await command('Page.navigate', url=site.as_uri())
        await asyncio.sleep(1)
        await check("heroStartStudyBtn.textContent==='开始复习'", 'first visit offers start')
        await check("[...document.querySelectorAll('dialog')].every(d=>!d.open && getComputedStyle(d).display==='none')", 'closed dialogs hidden')
        for width in [320, 390, 760, 1024, 1440]:
            await command('Emulation.setDeviceMetricsOverride', width=width, height=900, deviceScaleFactor=1, mobile=width < 761)
            await asyncio.sleep(.4)
            await check("document.documentElement.scrollWidth<=innerWidth && innerWidth===" + str(width), f'homepage fits {width}px')
            await check("[...document.querySelectorAll('.glass-nav__inner button')].every(b=>{const r=b.getBoundingClientRect();return r.left>=0 && r.right<=innerWidth})", f'navigation reachable {width}px')
            if width == 390:
                shot = await command('Page.captureScreenshot', format='png')
                (Path(tempfile.gettempdir()) / 'co-review-mobile-after.png').write_bytes(base64.b64decode(shot['data']))
        await click('#openSearchBtn')
        await check("searchModal.open && document.activeElement===globalSearchInput", 'search takes focus')
        await key('Tab', 9, 8)
        await check("!!document.activeElement.closest('#searchModal')", 'reverse tab stays in search')
        await key('Tab', 9)
        await check("document.activeElement===globalSearchInput", 'tab wraps to search input')
        await key('Escape', 27)
        await asyncio.sleep(.1)
        await check("!searchModal.open && document.activeElement===openSearchBtn", 'Escape restores opener')
        await click('[data-view=practice]')
        await select('#pracStatusSel', 'unanswered')
        stem = await evaluate("document.querySelector('.question-stem').textContent")
        await click('#toggleRevealBtn')
        await click('[data-self-grade=ok]')
        assert await evaluate("document.querySelector('.question-stem').textContent") == stem
        await check("!!document.querySelector('.analysis-panel') && document.querySelector('.practice-controls').textContent.includes('已保留当前题供回顾')", 'self grade retains question and analysis')
        await click('#toggleRevealBtn')
        await check("!document.querySelector('.analysis-panel') && toggleRevealBtn.getAttribute('aria-expanded')==='false'", 'saved answer can collapse')
        await click('#toggleRevealBtn')
        await check("!!document.querySelector('.analysis-panel')", 'saved answer can reopen')
        await click('#nextQBtn')
        assert await evaluate("document.querySelector('.question-stem').textContent") != stem
        print('PASS next question advances after review')
        await click('#openSheetBtn')
        await check("sheetDrawer.open && document.activeElement.id==='closeSheetDrawerBtn'", 'question navigator takes focus')
        await key('Escape', 27)
        await check("!sheetDrawer.open && document.activeElement.id==='openSheetBtn'", 'navigator restores focus')
        await select('#pracStatusSel', 'all')
        question_type = next(q['type'] for q in await evaluate('CO_REVIEW_DATA.questions.questions') if q.get('options'))
        await click(f'[data-prac-type="{question_type}"]')
        await select('#pracStatusSel', 'unanswered')
        stem = await evaluate("document.querySelector('.question-stem').textContent")
        await click('[data-choose-opt]')
        assert await evaluate("document.querySelector('.question-stem').textContent") == stem
        await check("!!document.querySelector('.analysis-panel') && document.querySelector('[aria-pressed=true]')!==null", 'objective answer retains analysis and selected state')
        await click('[data-view=home]')
        await check("document.querySelector('.ring-stats').textContent.includes('1/1 题自评掌握') && document.querySelector('.ring-stats').textContent.includes('/1）')", 'objective and subjective metrics separated')
        await click('#heroStartStudyBtn')
        await click('[data-select-ch=ch04]')
        await click('#chGoPracticeBtn')
        await check("document.querySelector('.practice-controls [data-exit-practice]')?.textContent.includes('第 4 章')", 'chapter practice offers exit to the selected chapter')
        await click('#nextQBtn')
        await click('.runner-nav [data-exit-practice]')
        await check("!!document.querySelector('.sidebar-ch.is-active[data-select-ch=ch04]') && document.activeElement.matches('.chapter-hero__title')", 'exit after changing questions returns to chapter content')
        point = await evaluate("document.querySelector('[data-practice-kp]').dataset.practiceKp")
        await click(f'[data-practice-kp="{point}"]')
        await select('#pracStatusSel', 'bookmarked')
        await check("!!document.querySelector('#resetPracticeFilterBtn')", 'empty point practice has no questions')
        await click('#resetPracticeFilterBtn')
        await check(f"!!document.querySelector('#clearKpScopeBtn') && activeQuestionCard.dataset.questionId===CO_REVIEW_DATA.questions.questions.find(q=>q.keyPointIds[0]==={json.dumps(point)}).id", 'reset keeps the original point in scope')
        await select('#pracStatusSel', 'bookmarked')
        await click('[data-exit-practice]')
        await check(f"document.activeElement.closest('.kp-card')?.id==={json.dumps(point)} && document.activeElement.getBoundingClientRect().top>=document.querySelector('.glass-nav').getBoundingClientRect().bottom", 'exit from empty practice restores the original point below navigation')
        await check("!!document.querySelector('.memory-note') && !!document.querySelector('.kp-card__body--priority strong')", 'priority points expose authored memory emphasis')
        await check("getComputedStyle(document.querySelector('.kp-card__body--priority strong')).color==='rgb(117, 64, 0)' && getComputedStyle(document.querySelector('.callout-box--pitfall')).color==='rgb(161, 44, 54)'", 'light memory and pitfall colors applied')
        await click('#themeToggleBtn')
        await check("getComputedStyle(document.querySelector('.kp-card__body--priority strong')).color==='rgb(255, 223, 145)' && getComputedStyle(document.querySelector('.callout-box--formula')).color==='rgb(159, 204, 236)'", 'dark memory and formula colors applied')
        await click('#themeToggleBtn')
        await click('[data-open-lab=cacheLab]')
        await check("!!document.querySelector('#cacheLab #returnFromLabBtn') && !!document.querySelector('#cacheReadout')", 'Cache experiment has return action')
        await click('#returnFromLabBtn')
        await check("document.activeElement.matches('[data-open-lab=cacheLab]') && !!document.querySelector('#ch04-kp09')", 'experiment returns to chapter and focus')
        await click('[data-view=home]')
        await check("heroStartStudyBtn.textContent==='继续第 4 章'", 'home reflects last chapter')
        await command('Page.reload')
        await asyncio.sleep(.8)
        await check("heroStartStudyBtn.textContent==='继续第 4 章' && document.querySelector('.ring-stats').textContent.includes('1/1 题自评掌握')", 'progress survives offline reload')
        await click('#openSearchBtn')
        await evaluate("globalSearchInput.value='Cache';globalSearchInput.dispatchEvent(new Event('input'))")
        await click('[data-hit-q]')
        await click('#openSheetBtn')
        await key('Escape', 27)
        # Reveal the selected question when subjective, then open its related point.
        await evaluate("document.querySelector('#toggleRevealBtn')?.click()")
        await click('[data-open-kp-drawer]')
        await check("kpDrawer.open && document.activeElement.id==='closeKpDrawerBtn'", 'knowledge drawer takes focus')
        await click('#kpDrawer [data-lightbox-group]')
        await check("lightboxModal.open && kpDrawer.open && document.activeElement.id==='closeLightboxBtn'", 'nested image preview takes focus')
        await key('Escape', 27)
        await check("!lightboxModal.open && kpDrawer.open && !!document.activeElement.closest('#kpDrawer')", 'nested preview returns focus to drawer')
        await key('Escape', 27)
        await check("!kpDrawer.open && !!document.activeElement.closest('#appRoot')", 'drawer returns focus to question')
        await click('[data-view=knowledge]')
        await click('[data-select-ch=ch04]')
        for width in [320, 390]:
            await command('Emulation.setDeviceMetricsOverride', width=width, height=844, deviceScaleFactor=1, mobile=True)
            for view in ['knowledge', 'practice', 'lab', 'notebook']:
                await click(f'[data-view={view}]')
                await check('document.documentElement.scrollWidth<=innerWidth', f'{view} fits {width}px')
        await click('[data-view=home]')
        await click('#themeToggleBtn')
        await check("document.documentElement.dataset.theme==='dark'", 'dark mode toggles')
        await click('#themeToggleBtn')

        # Interactive dynamic animations checks: deep-link presets, exact return focus,
        # interactive stepping, playback teardown, and responsive zero-overflow
        await command('Emulation.setDeviceMetricsOverride', width=1440, height=960, deviceScaleFactor=1, mobile=False)
        await click('[data-view=knowledge]')
        await click('[data-select-ch=ch09]')
        await click('#ch09-kp03 [data-open-lab=cpuCycleLab]')
        await check("!!document.querySelector('#cpuCycleLab #returnFromLabBtn') && cpuIntSel.value==='stack'", 'ch09-kp03 deep-links into CPU cycle with interrupt preset')
        await click('#cpuCycleLab [data-act=toggle]')
        await check("document.querySelector('#cpuCycleLab [data-act=toggle]').getAttribute('aria-pressed')==='true'", 'CPU animation starts playing')
        await click('#cpuCycleLab [data-act=next]')
        await check("document.querySelector('#cpuCycleLab [data-role=counter]').textContent==='2 / 16'", 'CPU animation steps cleanly')
        await click('#cpuCycleLab [data-cpu-instr=ADD_IND]')
        await check("document.querySelector('#cpuCycleLab [data-role=counter]').textContent==='1 / 20'", 'CPU indirect + interrupt shows 20 steps')
        await click('#cpuCycleLab [data-act=toggle]')
        await click('#returnFromLabBtn')
        await asyncio.sleep(.5)
        await check("document.activeElement.matches('#ch09-kp03 [data-open-lab=cpuCycleLab]')", 'return from shared lab restores exact ch09-kp03 button focus')

        await click('[data-select-ch=ch05]')
        await click('#ch05-kp03 [data-open-lab=ioDmaLab]')
        await check("!!document.querySelector('#ioDmaLab [data-io-mode=polling].btn--primary')", 'ch05-kp03 deep-links into I/O polling mode')
        await click('#ioDmaLab [data-io-mode=dma]')
        await check("document.querySelector('#ioDmaLab [data-role=counter]').textContent==='1 / 12'", 'DMA mode renders 12 steps')
        await click('#returnFromLabBtn')
        await check("document.activeElement.matches('#ch05-kp03 [data-open-lab=ioDmaLab]')", 'return from I/O lab restores exact ch05-kp03 focus')

        await click('[data-view=lab]')
        await check("document.querySelectorAll('.lab-jump-bar [data-lab-jump]').length===7 && document.querySelectorAll('.lab-card').length===7", 'all 7 lab cards and quick-jump bar rendered')
        await click('#pipelineLab [data-pipe-sc=data]')
        await check("document.querySelector('#pipeReadout').textContent.includes('10 Δt')", 'RAW stall shows 10 cycles')
        await click('#pipelineLab [data-pipe-mit=solve]')
        await check("document.querySelector('#pipeReadout').textContent.includes('8 Δt') && document.querySelector('#pipeStage').textContent.includes('旁路转发')", 'RAW forwarding shortens to 8 cycles')
        await click('#cacheSimSection [data-csim-preset=textbook]')
        await check("document.querySelector('#csimReason').textContent.includes('淘汰') && document.querySelector('#csimReason').textContent.includes('b')", 'Cache textbook preset LRU evicts b')
        await select('#csimPolicy', 'LFU')
        await evaluate("(()=>{const s=document.querySelector('#cacheSimSection [data-act=scrub]'); s.value=s.max; s.dispatchEvent(new Event('input'));})()")
        await check("document.querySelector('#csimReason').textContent.includes('淘汰') && document.querySelector('#csimReason').textContent.includes('a')", 'Cache textbook preset LFU evicts a')
        await evaluate("(()=>{const s=document.querySelector('#boothLab [data-act=scrub]'); s.value=s.max; s.dispatchEvent(new Event('input'));})()")
        await check("document.querySelector('#boothReadout').textContent.includes('1.11011111')", 'Booth Example 6.23 computes 1.11011111')
        await click('#busArbLab [data-bus-dev="1"]')
        await click('#busFaultChk')
        await evaluate("(()=>{const s=document.querySelector('#busArbLab [data-act=scrub]'); s.value=s.max; s.dispatchEvent(new Event('input'));})()")
        await check("document.querySelector('#busArbNote').textContent.includes('故障阻断')", 'Bus daisy-chain fault blocks downstream D3')

        for width in [320, 390, 760, 1024, 1440]:
            await command('Emulation.setDeviceMetricsOverride', width=width, height=900, deviceScaleFactor=1, mobile=width < 761)
            await asyncio.sleep(.25)
            await check("document.documentElement.scrollWidth<=innerWidth", f'upgraded lab fits {width}px')

        # Visual verification screenshots (desktop light, desktop dark, mobile 390px)
        await command('Emulation.setDeviceMetricsOverride', width=1440, height=960, deviceScaleFactor=1, mobile=False)
        await asyncio.sleep(.25)
        await evaluate("document.getElementById('cpuCycleLab').scrollIntoView({behavior:'instant'})")
        await asyncio.sleep(.2)
        shot_light = await command('Page.captureScreenshot', format='png')
        (Path(tempfile.gettempdir()) / 'co-review-lab-light-cpu.png').write_bytes(base64.b64decode(shot_light['data']))
        await evaluate("document.getElementById('ioDmaLab').scrollIntoView({behavior:'instant'})")
        await asyncio.sleep(.2)
        shot_mid = await command('Page.captureScreenshot', format='png')
        (Path(tempfile.gettempdir()) / 'co-review-lab-light-io.png').write_bytes(base64.b64decode(shot_mid['data']))
        await click('#themeToggleBtn')
        await evaluate("document.getElementById('boothLab').scrollIntoView({behavior:'instant'})")
        await asyncio.sleep(.2)
        shot_dark = await command('Page.captureScreenshot', format='png')
        (Path(tempfile.gettempdir()) / 'co-review-lab-dark-booth.png').write_bytes(base64.b64decode(shot_dark['data']))
        await click('#themeToggleBtn')
        await command('Emulation.setDeviceMetricsOverride', width=390, height=844, deviceScaleFactor=1, mobile=True)
        await evaluate("document.getElementById('cpuCycleLab').scrollIntoView({behavior:'instant'})")
        await asyncio.sleep(.2)
        shot_mob = await command('Page.captureScreenshot', format='png')
        (Path(tempfile.gettempdir()) / 'co-review-lab-mobile.png').write_bytes(base64.b64decode(shot_mob['data']))

        # Start playback then navigate away to verify clean unmount without JS errors
        await click('#cpuCycleLab [data-act=toggle]')
        await click('[data-view=home]')
        await asyncio.sleep(.7)
        await check('qaErrors.length===0', 'leaving lab mid-playback produces zero JS errors')

        await click('#openSearchBtn')
        await evaluate("globalSearchInput.value='IEEE 754';globalSearchInput.dispatchEvent(new Event('input'))")
        await click('[data-hit-kp="ch06-kp03"]')
        await click('[data-open-lab=ieeeLab]')
        await check("!!document.querySelector('#ieeeLab #returnFromLabBtn')", 'IEEE experiment has local return action')
        await click('#returnFromLabBtn')
        await check("!!document.querySelector('#ch06-kp03')", 'IEEE experiment returns to chapter')
        await click('#chGoPracticeBtn')
        await select('#pracChapterSel', 'ch08')
        await check("innerWidth===390 && [...document.querySelectorAll('[data-exit-practice]')].every(b=>b.getBoundingClientRect().right<=innerWidth && b.getBoundingClientRect().left>=0)", 'exit buttons fit mobile screen')
        await click('.practice-controls [data-exit-practice]')
        await check("innerWidth===390 && !!document.querySelector('.sidebar-ch.is-active[data-select-ch=ch08]') && document.activeElement.matches('.chapter-hero__title') && document.activeElement.getBoundingClientRect().bottom<=innerHeight", 'mobile exit follows changed chapter and skips the long sidebar')
        await command('Emulation.setEmulatedMedia', features=[{'name':'prefers-reduced-motion', 'value':'reduce'}])
        await check("""(async () => {
          const seen = new Set();
          const questions = CO_REVIEW_DATA.questions.questions;
          for (const ch of CO_REVIEW_DATA.knowledge.chapters) {
            document.querySelector('[data-select-ch="' + ch.id + '"]').click();
            for (const kp of ch.keyPoints) {
              const expected = questions.filter(q => q.keyPointIds[0] === kp.id);
              const button = document.querySelector('[data-practice-kp="' + kp.id + '"]');
              if (!expected.length || !button?.textContent.includes('本节练习 ' + expected.length + ' 题')) {
                throw new Error('Wrong entry count at ' + kp.id);
              }
              button.click();
              for (const [index, question] of expected.entries()) {
                const id = document.querySelector('#activeQuestionCard')?.dataset.questionId;
                const count = document.querySelector('.question-card__counter')?.textContent;
                if (id !== question.id || seen.has(id) || count !== (index + 1) + ' / ' + expected.length) {
                  throw new Error(kp.id + ' expected ' + question.id + ', got ' + id + ' at ' + count);
                }
                const previews = () => document.querySelectorAll('#activeQuestionCard .diagram-thumb').length;
                if (previews() !== (question.promptImageCount ?? question.images.length)) {
                  throw new Error('Incorrect prompt images at ' + id);
                }
                if (question.promptImageCount !== undefined) {
                  document.querySelector('#toggleRevealBtn').click();
                  if (previews() !== question.images.length) throw new Error('Missing solution image at ' + id);
                  document.querySelector('#toggleRevealBtn').click();
                }
                seen.add(id);
                if (index + 1 < expected.length) document.querySelector('#nextQBtn').click();
              }
              document.querySelector('[data-exit-practice]').click();
              await new Promise(requestAnimationFrame);
            }
          }
          return seen.size === questions.length && !qaErrors.length;
        })()""", 'every subsection shows exactly its own questions with no repeats')
        await click('[data-view=home]')
        await click('[data-open-set=homework]')
        await check("pracAssignmentSel.options.length===6 && document.querySelector('.question-card__counter').textContent==='1 / 128'", 'homework includes every assignment')
        await check("""(() => {
          const ids = CO_REVIEW_DATA.reviewSets.sets.find(s => s.id === 'homework').questionIds;
          let offset = 0;
          for (const [index, size] of [25, 25, 25, 26, 27].entries()) {
            const select = document.querySelector('#pracAssignmentSel');
            select.selectedIndex = index + 1;
            const name = select.value;
            select.dispatchEvent(new Event('change'));
            for (let n = 1; n <= size; n++) {
              const card = document.querySelector('#activeQuestionCard');
              if (card.dataset.questionId !== ids[offset++] ||
                  card.querySelector('.question-card__counter').textContent !== n + ' / ' + size ||
                  !card.textContent.includes(name + ' · 第' + n + '题')) throw new Error(name + ' #' + n);
              if (index === 0 && n === 10) {
                if (!card.textContent.includes('通用寄存器')) throw new Error('Missing homework option');
                card.querySelector('[data-choose-opt=C]').click();
                if (!document.querySelector('[data-choose-opt=C].is-correct')) throw new Error('Invalid grade');
              }
              if (index === 1 && n === 3 && card.querySelectorAll('.option-btn .katex').length !== 4) {
                throw new Error('Missing formula options');
              }
              if (n < size) document.querySelector('#nextQBtn').click();
            }
          }
          return offset === ids.length && !qaErrors.length;
        })()""", 'all five homework filters preserve numbering, source, choices and formula options')
        await click('[data-prac-type=计算题]')
        await check("!!document.querySelector('#subjectiveScratch')", 'homework type filter uses original categories')
        await click('[data-prac-mode=chapter]')
        await select('#pracChapterSel', 'ch08')
        await click('#openSheetBtn')
        await click('[data-sheet-idx="6"]')
        await check("activeQuestionCard.dataset.questionId==='q-ch08-007' && !!document.querySelector('[data-choose-opt=C].is-correct') && !document.querySelector('#pracAssignmentSel')", 'chapter and homework share the same answer and reset incompatible filters')
        await click('#openSearchBtn')
        await evaluate("globalSearchInput.value='第一次作业第10题';globalSearchInput.dispatchEvent(new Event('input'))")
        await check("document.querySelectorAll('[data-hit-q]').length===1", 'homework search does not duplicate lecture hits')
        await click('[data-hit-q="q-ch08-007"]')
        await check("pracAssignmentSel.value==='第一次作业' && activeQuestionCard.textContent.includes('通用寄存器') && document.querySelector('.question-card__counter').textContent==='10 / 25'", 'search opens the original assignment number and wording')
        # Seed a nearly completed session in this disposable browser profile.
        await evaluate("(()=>{const s=JSON.parse(localStorage.co_review_state_v1);CO_REVIEW_DATA.questions.questions.slice(1).forEach(q=>s.answers[q.id]={grade:'ok'});delete s.answers[CO_REVIEW_DATA.questions.questions[0].id];localStorage.co_review_state_v1=JSON.stringify(s);})()")
        await command('Page.reload')
        await asyncio.sleep(.8)
        await click('[data-view=practice]')
        await select('#pracStatusSel', 'unanswered')
        await click('#toggleRevealBtn')
        await click('[data-self-grade=ok]')
        await check("nextQBtn.textContent==='结束本轮' && !nextQBtn.disabled && !!document.querySelector('.analysis-panel')", 'last answer retains review and finish action')
        await click('#nextQBtn')
        await check("document.querySelector('.empty-state__title').textContent.includes('没有匹配题目')", 'finish leaves completed filtered session')
        await check('qaErrors.length===0', 'no JavaScript errors')
        await command('Page.navigate', url=site.as_uri() + '?set=homework')
        await asyncio.sleep(1)
        await check("pracSetSel.value==='homework' && pracAssignmentSel.options.length===6 && !qaErrors.length", 'direct homework link opens all five assignments')
        print('Screenshot:', Path(tempfile.gettempdir()) / 'co-review-mobile-after.png')


def main():
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as profile:
        browser = subprocess.Popen([str(CHROME), '--headless', '--disable-background-networking',
                                    '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'],
                                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        try:
            port_file = Path(profile) / 'DevToolsActivePort'
            for _ in range(100):
                if port_file.exists():
                    break
                time.sleep(.1)
            port = port_file.read_text().splitlines()[0]
            with urllib.request.urlopen('http://127.0.0.1:' + port + '/json/list', timeout=10) as response:
                target = json.load(response)[0]
            asyncio.run(verify(target['webSocketDebuggerUrl']))
        finally:
            subprocess.run(['taskkill', '/T', '/F', '/PID', str(browser.pid)], capture_output=True)
            browser.wait()


if __name__ == '__main__':
    main()

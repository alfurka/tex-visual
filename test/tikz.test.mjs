// What a TikZ picture is given of the preamble (src/webview/latex.js): the engine that draws it has a format of
// its own, with fewer packages than the document, so what is sent has to hold there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scan } from '../src/webview/latex.js';

const setup = (...preamble) => scan(['\\documentclass{article}', ...preamble, '\\begin{document}', 'x', ''].join('\n')).meta;
const lines = (s) => s.split('\n');

test('a definition holds whether or not the engine knows the command', () => {
  const m = setup(
    '\\usepackage{fancyhdr}',
    '\\renewcommand{\\headrulewidth}{0pt}',            // fancyhdr's: undefined in the engine
    '\\newcommand*{\\E}[1][X]{\\mathbb{E}[#1]}',       // or one it may already have
    '\\newcommand\\bare{b}',
    '\\providecommand{\\keep}{k}',
    '\\def\\d#1{\\mathrm{d}#1}',
  );
  assert.deepEqual(lines(m.tikzSetup), [
    '\\providecommand{\\headrulewidth}{}\\renewcommand{\\headrulewidth}{0pt}',
    '\\providecommand{\\E}{}\\renewcommand*{\\E}[1][X]{\\mathbb{E}[#1]}',
    '\\providecommand{\\bare}{}\\renewcommand{\\bare}{b}',
    '\\providecommand{\\keep}{k}',
    '\\def\\d#1{\\mathrm{d}#1}',
  ]);
});

test('the packages the engine has are loaded, once, and the others left out', () => {
  const m = setup(
    '\\usepackage{amsmath, amssymb}',
    '\\usepackage[margin=1in]{geometry}',
    '\\usepackage{mathtools,booktabs}',                // mathtools loads amsmath: already there
    '\\usepackage{tikz-cd}',
    '\\usetikzlibrary{positioning,calc}',
    '\\DeclareMathOperator*{\\argmax}{arg\\,max}',
  );
  assert.deepEqual(lines(m.tikzSetup), [
    '\\usepackage{amsmath}', '\\usepackage{amssymb}', '\\usepackage{tikz-cd}',
    '\\usetikzlibrary{positioning,calc}',
    '\\providecommand{\\argmax}{}\\renewcommand{\\argmax}{\\mathop{\\mathrm{arg\\,max}}}',
  ]);
});

test('pgfplots is kept apart, for the pictures that draw an axis', () => {
  const m = setup('\\usepackage{tikz}', '\\pgfplotsset{compat=1.18}', '\\usepackage{pgfplots}', '\\usepgfplotslibrary{fillbetween}', '\\tikzset{box/.style={draw=#1}}');
  assert.equal(m.tikzSetup, '\\tikzset{box/.style={draw=#1}}');
  assert.deepEqual(lines(m.tikzPlots), ['\\usepackage{pgfplots}', '\\pgfplotsset{compat=1.18}', '\\usepgfplotslibrary{fillbetween}']);
  assert.equal(setup().tikzPlots, '\\usepackage{pgfplots}', 'an axis in a document that loads pgfplots some other way still gets it');
});

test('a color defined inside a macro, in terms of its arguments, is not sent on its own', () => {
  const m = setup('\\definecolor{taskH}{HTML}{1D6F82}', '\\def\\taskcolor#1#2\\relax{\\colorlet{tc}{task#1}}');
  assert.equal(m.tikzSetup, '\\definecolor{taskH}{HTML}{1D6F82}');
  assert.ok(m.colors.taskH, 'the editor itself still knows the color');
});

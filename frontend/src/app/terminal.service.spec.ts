import { TerminalService } from './terminal.service';

describe('TerminalService', () => {
  it('buffers writes before xterm is attached', () => {
    const terminal = new TerminalService();
    terminal.writeln('$ run main.py');
    terminal.write('[0, 1]\n');
    expect(terminal.text()).toBe('$ run main.py\n[0, 1]\n');
    terminal.clear();
    expect(terminal.text()).toBe('');
  });
});

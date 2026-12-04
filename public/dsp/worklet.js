import { PedalDSP } from './core.js'
class LabProcessor extends AudioWorkletProcessor {
  constructor({processorOptions}) {
    super()
    this.dsp = new PedalDSP(processorOptions.type, sampleRate, processorOptions.params)
    this.blocks = 0
    this.port.onmessage = ({data}) => {
      if (data.params) Object.assign(this.dsp.target, data.params)
      if (data.bypass !== undefined) this.dsp.bypassTarget = Number(data.bypass)
      if (data.command) this.dsp.command(data.command)
    }
  }
  process(inputs, outputs) {
    const input = inputs[0]?.[0], out = outputs[0][0], aux = outputs[1][0]
    for (let i = 0; i < out.length; i++) {
      out[i] = this.dsp.tick(input?.[i] ?? 0)
      aux[i] = this.dsp.aux
    }
    if (++this.blocks % 16 === 0) {
      const {mod, delayTime, pitch, reduction, length, pos, mode} = this.dsp
      this.port.postMessage({mod, delayTime, pitch, reduction, length, pos, mode})
    }
    return true
  }
}
registerProcessor('lab-pedal', LabProcessor)

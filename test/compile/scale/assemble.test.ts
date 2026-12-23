import {parse, View} from 'vega';
import {compile} from '../../../src/compile/compile.js';
import {Scale} from '../../../src/scale.js';
import {assembleScaleRange, assembleScales} from '../../../src/compile/scale/assemble.js';
import {SignalRefWrapper} from '../../../src/compile/signal.js';
import {parseConcatModel, parseFacetModelWithScale, parseLayerModel, parseUnitModelWithScale} from '../../util.js';

describe('compile/scale/assemble', () => {
  describe('assembleScales', () => {
    it.each<[string, Scale, number[]]>([
      ['full circle', {}, [0.25, 0.75, 1.25, 1.75]],
      ['reversed full circle', {range: [Math.PI, -Math.PI]}, [0.75, 0.25, -0.25, -0.75]],
      ['partial circle', {rangeMax: Math.PI}, [0, 1 / 3, 2 / 3, 1]],
      ['explicit zero padding', {padding: 0}, [0, 2 / 3, 4 / 3, 2]],
    ])('positions ordinal text on a %s theta scale', async (_name, scale, angles) => {
      const quadrants = ['N', 'E', 'S', 'W'];
      const {spec} = compile({
        data: {values: quadrants.map((quadrant) => ({quadrant}))},
        encoding: {theta: {field: 'quadrant', type: 'ordinal', sort: null, scale}, text: {field: 'quadrant'}},
        layer: [{mark: {type: 'text', radius: 50}}],
      });
      const view = await new View(parse(spec), {renderer: 'none'}).runAsync();
      const theta = view.scale('theta');
      for (const [i, quadrant] of quadrants.entries()) {
        expect(theta(quadrant)).toBeCloseTo(angles[i] * Math.PI);
      }
      view.finalize();
    });

    it('includes all scales for concat', () => {
      const model = parseConcatModel({
        vconcat: [
          {
            mark: 'point',
            encoding: {
              x: {field: 'a', type: 'ordinal'},
            },
          },
          {
            mark: 'bar',
            encoding: {
              x: {field: 'b', type: 'ordinal'},
              y: {field: 'c', type: 'quantitative'},
            },
          },
        ],
      });

      model.parseScale();
      const scales = assembleScales(model);
      expect(scales).toHaveLength(3);
    });

    it('includes all scales from children for layer, both shared and independent', () => {
      const model = parseLayerModel({
        layer: [
          {
            mark: 'point',
            encoding: {
              x: {field: 'a', type: 'quantitative'},
              y: {field: 'c', type: 'quantitative'},
            },
          },
          {
            mark: 'point',
            encoding: {
              x: {field: 'b', type: 'quantitative'},
              y: {field: 'c', type: 'quantitative'},
            },
          },
        ],
        resolve: {
          scale: {
            x: 'independent',
          },
        },
      });

      model.parseScale();
      const scales = assembleScales(model);
      expect(scales).toHaveLength(3); // 2 x, 1 y
    });

    it('includes shared scales, but not independent scales (as they are nested) for facet.', () => {
      const model = parseFacetModelWithScale({
        facet: {
          column: {field: 'a', type: 'nominal', header: {format: 'd'}},
        },
        spec: {
          mark: 'point',
          encoding: {
            x: {field: 'b', type: 'quantitative'},
            y: {field: 'c', type: 'quantitative'},
          },
        },
        resolve: {
          scale: {x: 'independent'},
        },
      });

      const scales = assembleScales(model);
      expect(scales).toHaveLength(1);
      expect(scales[0].name).toBe('y');
    });
  });

  describe('assembleScaleRange', () => {
    it('replaces a step constant with a signal', () => {
      expect(assembleScaleRange({step: 21}, 'x', 'x')).toEqual({step: {signal: 'x_step'}});
    });

    it('updates width signal when renamed.', () => {
      const model = parseUnitModelWithScale({
        mark: 'point',
        encoding: {
          x: {field: 'x', type: 'quantitative'},
        },
      });

      // mock renaming
      model.renameSignal('width', 'new_width');

      expect(
        assembleScaleRange([0, SignalRefWrapper.fromName(model.getSignalName.bind(model), 'width')], 'x', 'x'),
      ).toEqual([0, {signal: 'new_width'}]);
    });

    it('updates height signal when renamed.', () => {
      const model = parseUnitModelWithScale({
        mark: 'point',
        encoding: {
          x: {field: 'y', type: 'quantitative'},
        },
      });

      // mock renaming
      model.renameSignal('height', 'new_height');

      expect(
        assembleScaleRange([0, SignalRefWrapper.fromName(model.getSignalName.bind(model), 'height')], 'x', 'x'),
      ).toEqual([0, {signal: 'new_height'}]);
    });
  });
});

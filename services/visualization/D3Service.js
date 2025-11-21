const d3 = require('d3');
const { JSDOM } = require('jsdom');
const fs = require('fs');
const path = require('path');
const logger = require('../../utils/logger');

/**
 * D3.js Service for Advanced Data Visualizations
 * Handles complex charts and custom visualizations
 */
class D3Service {
  constructor() {
    this.defaultWidth = 800;
    this.defaultHeight = 600;
    this.defaultMargin = { top: 40, right: 80, bottom: 60, left: 80 };
  }

  /**
   * Create SVG DOM context
   */
  createSVGContext(width = this.defaultWidth, height = this.defaultHeight) {
    const dom = new JSDOM(`<!DOCTYPE html><html><body></body></html>`);
    const document = dom.window.document;
    const svg = d3.select(document.body)
      .append('svg')
      .attr('width', width)
      .attr('height', height)
      .attr('xmlns', 'http://www.w3.org/2000/svg');

    return { dom, document, svg };
  }

  /**
   * Generate advanced burndown chart with trend analysis
   */
  async generateAdvancedBurndownChart(data, options = {}) {
    try {
      const { width = 800, height = 600, margin = this.defaultMargin } = options;
      const { dom, svg } = this.createSVGContext(width, height);

      const innerWidth = width - margin.left - margin.right;
      const innerHeight = height - margin.top - margin.bottom;

      // Parse dates
      const parseDate = d3.timeParse('%Y-%m-%d');
      const dates = data.dates.map(parseDate);

      // Create scales
      const xScale = d3.scaleTime()
        .domain(d3.extent(dates))
        .range([0, innerWidth]);

      const yScale = d3.scaleLinear()
        .domain([0, d3.max([
          d3.max(data.remainingStoryPoints),
          d3.max(data.idealRemaining),
          d3.max(data.completedStoryPoints)
        ])])
        .range([innerHeight, 0]);

      // Create line generators
      const line = d3.line()
        .x((d, i) => xScale(dates[i]))
        .y(d => yScale(d))
        .curve(d3.curveMonotoneX);

      const area = d3.area()
        .x((d, i) => xScale(dates[i]))
        .y0(innerHeight)
        .y1(d => yScale(d))
        .curve(d3.curveMonotoneX);

      // Create main group
      const g = svg.append('g')
        .attr('transform', `translate(${margin.left},${margin.top})`);

      // Add axes
      g.append('g')
        .attr('transform', `translate(0,${innerHeight})`)
        .call(d3.axisBottom(xScale).tickFormat(d3.timeFormat('%m/%d')));

      g.append('g')
        .call(d3.axisLeft(yScale));

      // Add axis labels
      g.append('text')
        .attr('transform', 'rotate(-90)')
        .attr('y', 0 - margin.left)
        .attr('x', 0 - (innerHeight / 2))
        .attr('dy', '1em')
        .style('text-anchor', 'middle')
        .style('font-size', '12px')
        .text('Story Points');

      g.append('text')
        .attr('transform', `translate(${innerWidth / 2}, ${innerHeight + margin.bottom - 10})`)
        .style('text-anchor', 'middle')
        .style('font-size', '12px')
        .text('Sprint Days');

      // Add completed area (fill)
      g.append('path')
        .datum(data.completedStoryPoints)
        .attr('fill', 'rgba(54, 162, 235, 0.3)')
        .attr('d', area);

      // Add ideal burndown line
      g.append('path')
        .datum(data.idealRemaining)
        .attr('fill', 'none')
        .attr('stroke', '#10B981')
        .attr('stroke-width', 2)
        .attr('stroke-dasharray', '5,5')
        .attr('d', line);

      // Add actual burndown line
      g.append('path')
        .datum(data.remainingStoryPoints)
        .attr('fill', 'none')
        .attr('stroke', '#EF4444')
        .attr('stroke-width', 3)
        .attr('d', line);

      // Add data points
      g.selectAll('.actual-point')
        .data(data.remainingStoryPoints)
        .enter().append('circle')
        .attr('class', 'actual-point')
        .attr('cx', (d, i) => xScale(dates[i]))
        .attr('cy', d => yScale(d))
        .attr('r', 4)
        .attr('fill', '#EF4444')
        .attr('stroke', 'white')
        .attr('stroke-width', 2);

      // Add trend line if enough data points
      if (data.remainingStoryPoints.length >= 3) {
        const trendData = this.calculateTrendLine(data.remainingStoryPoints, dates);
        
        g.append('path')
          .datum(trendData)
          .attr('fill', 'none')
          .attr('stroke', '#F59E0B')
          .attr('stroke-width', 2)
          .attr('stroke-dasharray', '3,3')
          .attr('d', d3.line()
            .x(d => xScale(d.date))
            .y(d => yScale(d.value))
            .curve(d3.curveLinear)
          );
      }

      // Add legend
      const legend = g.append('g')
        .attr('transform', `translate(${innerWidth - 150}, 20)`);

      const legendData = [
        { label: 'Actual', color: '#EF4444', dash: 'none' },
        { label: 'Ideal', color: '#10B981', dash: '5,5' },
        { label: 'Completed', color: 'rgba(54, 162, 235, 0.5)', dash: 'none' },
        { label: 'Trend', color: '#F59E0B', dash: '3,3' }
      ];

      legendData.forEach((item, i) => {
        const legendRow = legend.append('g')
          .attr('transform', `translate(0, ${i * 20})`);

        legendRow.append('line')
          .attr('x1', 0)
          .attr('x2', 20)
          .attr('stroke', item.color)
          .attr('stroke-width', 2)
          .attr('stroke-dasharray', item.dash);

        legendRow.append('text')
          .attr('x', 25)
          .attr('y', 5)
          .style('font-size', '12px')
          .text(item.label);
      });

      // Add title
      svg.append('text')
        .attr('x', width / 2)
        .attr('y', 25)
        .attr('text-anchor', 'middle')
        .style('font-size', '16px')
        .style('font-weight', 'bold')
        .text(options.title || 'Advanced Sprint Burndown Analysis');

      return {
        svg: svg.node().outerHTML,
        dom: dom
      };
    } catch (error) {
      logger.error('Failed to generate advanced burndown chart:', error);
      throw error;
    }
  }

  /**
   * Generate velocity trends with statistical analysis
   */
  async generateVelocityTrendsChart(data, options = {}) {
    try {
      const { width = 800, height = 600, margin = this.defaultMargin } = options;
      const { dom, svg } = this.createSVGContext(width, height);

      const innerWidth = width - margin.left - margin.right;
      const innerHeight = height - margin.top - margin.bottom;

      // Create scales
      const xScale = d3.scaleBand()
        .domain(data.sprints)
        .range([0, innerWidth])
        .padding(0.1);

      const yScale = d3.scaleLinear()
        .domain([0, d3.max([
          d3.max(data.plannedStoryPoints),
          d3.max(data.completedStoryPoints)
        ])])
        .range([innerHeight, 0]);

      // Create main group
      const g = svg.append('g')
        .attr('transform', `translate(${margin.left},${margin.top})`);

      // Add axes
      g.append('g')
        .attr('transform', `translate(0,${innerHeight})`)
        .call(d3.axisBottom(xScale));

      g.append('g')
        .call(d3.axisLeft(yScale));

      // Add planned bars
      g.selectAll('.planned-bar')
        .data(data.plannedStoryPoints)
        .enter().append('rect')
        .attr('class', 'planned-bar')
        .attr('x', (d, i) => xScale(data.sprints[i]))
        .attr('y', d => yScale(d))
        .attr('width', xScale.bandwidth() / 2)
        .attr('height', d => innerHeight - yScale(d))
        .attr('fill', 'rgba(255, 206, 86, 0.7)')
        .attr('stroke', '#FBBF24')
        .attr('stroke-width', 1);

      // Add completed bars
      g.selectAll('.completed-bar')
        .data(data.completedStoryPoints)
        .enter().append('rect')
        .attr('class', 'completed-bar')
        .attr('x', (d, i) => xScale(data.sprints[i]) + xScale.bandwidth() / 2)
        .attr('y', d => yScale(d))
        .attr('width', xScale.bandwidth() / 2)
        .attr('height', d => innerHeight - yScale(d))
        .attr('fill', 'rgba(75, 192, 192, 0.7)')
        .attr('stroke', '#10B981')
        .attr('stroke-width', 1);

      // Add average line
      const avgLine = d3.line()
        .x((d, i) => xScale(data.sprints[i]) + xScale.bandwidth() / 2)
        .y(() => yScale(data.averageVelocity));

      g.append('path')
        .datum(data.sprints)
        .attr('fill', 'none')
        .attr('stroke', '#EF4444')
        .attr('stroke-width', 3)
        .attr('stroke-dasharray', '5,5')
        .attr('d', avgLine);

      // Add velocity variance indicators
      const velocityVariance = this.calculateVariance(data.completedStoryPoints);
      const stdDev = Math.sqrt(velocityVariance);

      g.append('path')
        .datum(data.sprints)
        .attr('fill', 'none')
        .attr('stroke', 'rgba(239, 68, 68, 0.3)')
        .attr('stroke-width', 1)
        .attr('d', d3.line()
          .x((d, i) => xScale(data.sprints[i]) + xScale.bandwidth() / 2)
          .y(() => yScale(data.averageVelocity + stdDev))
        );

      g.append('path')
        .datum(data.sprints)
        .attr('fill', 'none')
        .attr('stroke', 'rgba(239, 68, 68, 0.3)')
        .attr('stroke-width', 1)
        .attr('d', d3.line()
          .x((d, i) => xScale(data.sprints[i]) + xScale.bandwidth() / 2)
          .y(() => yScale(Math.max(0, data.averageVelocity - stdDev)))
        );

      // Add statistical annotations
      g.append('text')
        .attr('x', innerWidth - 10)
        .attr('y', yScale(data.averageVelocity) - 10)
        .attr('text-anchor', 'end')
        .style('font-size', '12px')
        .style('fill', '#EF4444')
        .text(`Avg: ${data.averageVelocity.toFixed(1)}`);

      g.append('text')
        .attr('x', innerWidth - 10)
        .attr('y', yScale(data.averageVelocity) + 15)
        .attr('text-anchor', 'end')
        .style('font-size', '10px')
        .style('fill', '#6B7280')
        .text(`σ: ±${stdDev.toFixed(1)}`);

      // Add axis labels
      g.append('text')
        .attr('transform', 'rotate(-90)')
        .attr('y', 0 - margin.left)
        .attr('x', 0 - (innerHeight / 2))
        .attr('dy', '1em')
        .style('text-anchor', 'middle')
        .style('font-size', '12px')
        .text('Story Points');

      g.append('text')
        .attr('transform', `translate(${innerWidth / 2}, ${innerHeight + margin.bottom - 10})`)
        .style('text-anchor', 'middle')
        .style('font-size', '12px')
        .text('Sprints');

      // Add title
      svg.append('text')
        .attr('x', width / 2)
        .attr('y', 25)
        .attr('text-anchor', 'middle')
        .style('font-size', '16px')
        .style('font-weight', 'bold')
        .text(options.title || 'Team Velocity Analysis with Statistical Trends');

      return {
        svg: svg.node().outerHTML,
        dom: dom
      };
    } catch (error) {
      logger.error('Failed to generate velocity trends chart:', error);
      throw error;
    }
  }

  /**
   * Generate interactive cumulative flow diagram
   */
  async generateCumulativeFlowDiagram(data, options = {}) {
    try {
      const { width = 1000, height = 600, margin = this.defaultMargin } = options;
      const { dom, svg } = this.createSVGContext(width, height);

      const innerWidth = width - margin.left - margin.right;
      const innerHeight = height - margin.top - margin.bottom;

      // Parse dates
      const parseDate = d3.timeParse('%Y-%m-%d');
      const dates = data.dates.map(parseDate);

      // Prepare stacked data
      const statuses = Object.keys(data.cumulativeData);
      const stackedData = statuses.map(status => {
        return data.dates.map((date, i) => ({
          date: dates[i],
          status,
          value: data.cumulativeData[status][i] || 0
        }));
      });

      // Create stack layout
      const stack = d3.stack()
        .keys(statuses)
        .value((d, key) => {
          const point = d.find(p => p.status === key);
          return point ? point.value : 0;
        });

      // Transform data for stacking
      const transformedData = data.dates.map((date, i) => {
        const obj = { date: dates[i] };
        statuses.forEach(status => {
          obj[status] = data.cumulativeData[status][i] || 0;
        });
        return obj;
      });

      const series = stack(transformedData);

      // Create scales
      const xScale = d3.scaleTime()
        .domain(d3.extent(dates))
        .range([0, innerWidth]);

      const yScale = d3.scaleLinear()
        .domain([0, d3.max(series, d => d3.max(d, d => d[1]))])
        .range([innerHeight, 0]);

      // Color scale
      const colorScale = d3.scaleOrdinal()
        .domain(statuses)
        .range(['#EF4444', '#F59E0B', '#3B82F6', '#10B981']);

      // Create main group
      const g = svg.append('g')
        .attr('transform', `translate(${margin.left},${margin.top})`);

      // Create area generator
      const area = d3.area()
        .x(d => xScale(d.data.date))
        .y0(d => yScale(d[0]))
        .y1(d => yScale(d[1]))
        .curve(d3.curveCardinal);

      // Add areas
      g.selectAll('.area')
        .data(series)
        .enter().append('path')
        .attr('class', 'area')
        .attr('d', area)
        .attr('fill', d => colorScale(d.key))
        .attr('opacity', 0.8)
        .attr('stroke', d => d3.color(colorScale(d.key)).darker())
        .attr('stroke-width', 1);

      // Add axes
      g.append('g')
        .attr('transform', `translate(0,${innerHeight})`)
        .call(d3.axisBottom(xScale).tickFormat(d3.timeFormat('%m/%d')));

      g.append('g')
        .call(d3.axisLeft(yScale));

      // Add axis labels
      g.append('text')
        .attr('transform', 'rotate(-90)')
        .attr('y', 0 - margin.left)
        .attr('x', 0 - (innerHeight / 2))
        .attr('dy', '1em')
        .style('text-anchor', 'middle')
        .style('font-size', '12px')
        .text('Cumulative Task Count');

      g.append('text')
        .attr('transform', `translate(${innerWidth / 2}, ${innerHeight + margin.bottom - 10})`)
        .style('text-anchor', 'middle')
        .style('font-size', '12px')
        .text('Date');

      // Add legend
      const legend = g.append('g')
        .attr('transform', `translate(${innerWidth - 120}, 20)`);

      statuses.forEach((status, i) => {
        const legendRow = legend.append('g')
          .attr('transform', `translate(0, ${i * 25})`);

        legendRow.append('rect')
          .attr('width', 18)
          .attr('height', 18)
          .attr('fill', colorScale(status))
          .attr('opacity', 0.8);

        legendRow.append('text')
          .attr('x', 25)
          .attr('y', 14)
          .style('font-size', '12px')
          .text(status);
      });

      // Add workflow flow indicators
      this.addWorkflowFlowIndicators(g, data, xScale, yScale, innerWidth, innerHeight);

      // Add title
      svg.append('text')
        .attr('x', width / 2)
        .attr('y', 25)
        .attr('text-anchor', 'middle')
        .style('font-size', '16px')
        .style('font-weight', 'bold')
        .text(options.title || 'Cumulative Flow Diagram with Workflow Analysis');

      return {
        svg: svg.node().outerHTML,
        dom: dom
      };
    } catch (error) {
      logger.error('Failed to generate cumulative flow diagram:', error);
      throw error;
    }
  }

  /**
   * Generate team performance heat map
   */
  async generateTeamPerformanceHeatmap(data, options = {}) {
    try {
      const { width = 800, height = 600, margin = this.defaultMargin } = options;
      const { dom, svg } = this.createSVGContext(width, height);

      const innerWidth = width - margin.left - margin.right;
      const innerHeight = height - margin.top - margin.bottom;

      const members = data.members.map(m => m.name);
      const metrics = ['Tasks', 'Story Points', 'Productivity', 'Utilization'];

      // Create scales
      const xScale = d3.scaleBand()
        .domain(metrics)
        .range([0, innerWidth])
        .padding(0.1);

      const yScale = d3.scaleBand()
        .domain(members)
        .range([0, innerHeight])
        .padding(0.1);

      // Normalize data for heatmap
      const normalizedData = [];
      metrics.forEach(metric => {
        const values = data.members.map(member => {
          switch(metric) {
            case 'Tasks': return member.tasksCompleted;
            case 'Story Points': return member.storyPointsCompleted;
            case 'Productivity': return member.productivity;
            case 'Utilization': return member.activeDays;
            default: return 0;
          }
        });

        const max = d3.max(values);
        values.forEach((value, i) => {
          normalizedData.push({
            member: members[i],
            metric: metric,
            value: value,
            normalized: max > 0 ? value / max : 0
          });
        });
      });

      // Color scale
      const colorScale = d3.scaleSequential(d3.interpolateYlOrRd)
        .domain([0, 1]);

      // Create main group
      const g = svg.append('g')
        .attr('transform', `translate(${margin.left},${margin.top})`);

      // Add rectangles
      g.selectAll('.cell')
        .data(normalizedData)
        .enter().append('rect')
        .attr('class', 'cell')
        .attr('x', d => xScale(d.metric))
        .attr('y', d => yScale(d.member))
        .attr('width', xScale.bandwidth())
        .attr('height', yScale.bandwidth())
        .attr('fill', d => colorScale(d.normalized))
        .attr('stroke', 'white')
        .attr('stroke-width', 2);

      // Add text labels
      g.selectAll('.cell-text')
        .data(normalizedData)
        .enter().append('text')
        .attr('class', 'cell-text')
        .attr('x', d => xScale(d.metric) + xScale.bandwidth() / 2)
        .attr('y', d => yScale(d.member) + yScale.bandwidth() / 2)
        .attr('text-anchor', 'middle')
        .attr('dy', '0.35em')
        .style('font-size', '12px')
        .style('font-weight', 'bold')
        .style('fill', d => d.normalized > 0.6 ? 'white' : 'black')
        .text(d => d.value);

      // Add axes
      g.append('g')
        .attr('transform', `translate(0,${innerHeight})`)
        .call(d3.axisBottom(xScale));

      g.append('g')
        .call(d3.axisLeft(yScale));

      // Add color scale legend
      const legendWidth = 200;
      const legendHeight = 20;
      const legendScale = d3.scaleLinear()
        .domain([0, 1])
        .range([0, legendWidth]);

      const legend = g.append('g')
        .attr('transform', `translate(${innerWidth - legendWidth - 20}, ${innerHeight + 40})`);

      // Create gradient
      const defs = svg.append('defs');
      const gradient = defs.append('linearGradient')
        .attr('id', 'heatmap-gradient');

      gradient.selectAll('stop')
        .data(d3.range(0, 1.1, 0.1))
        .enter().append('stop')
        .attr('offset', d => `${d * 100}%`)
        .attr('stop-color', d => colorScale(d));

      legend.append('rect')
        .attr('width', legendWidth)
        .attr('height', legendHeight)
        .style('fill', 'url(#heatmap-gradient)');

      legend.append('g')
        .attr('transform', `translate(0, ${legendHeight})`)
        .call(d3.axisBottom(legendScale).ticks(5).tickFormat(d3.format('.0%')));

      legend.append('text')
        .attr('x', legendWidth / 2)
        .attr('y', -5)
        .attr('text-anchor', 'middle')
        .style('font-size', '12px')
        .text('Performance Intensity');

      // Add title
      svg.append('text')
        .attr('x', width / 2)
        .attr('y', 25)
        .attr('text-anchor', 'middle')
        .style('font-size', '16px')
        .style('font-weight', 'bold')
        .text(options.title || 'Team Performance Heatmap');

      return {
        svg: svg.node().outerHTML,
        dom: dom
      };
    } catch (error) {
      logger.error('Failed to generate team performance heatmap:', error);
      throw error;
    }
  }

  // ==================== UTILITY METHODS ====================

  /**
   * Calculate trend line using linear regression
   */
  calculateTrendLine(values, dates) {
    const n = values.length;
    if (n < 2) return [];

    const xValues = dates.map((d, i) => i);
    const yValues = values;

    const sumX = d3.sum(xValues);
    const sumY = d3.sum(yValues);
    const sumXY = d3.sum(xValues.map((x, i) => x * yValues[i]));
    const sumXX = d3.sum(xValues.map(x => x * x));

    const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
    const intercept = (sumY - slope * sumX) / n;

    return xValues.map((x, i) => ({
      date: dates[i],
      value: slope * x + intercept
    }));
  }

  /**
   * Calculate variance
   */
  calculateVariance(values) {
    const mean = d3.mean(values);
    return d3.mean(values.map(v => Math.pow(v - mean, 2)));
  }

  /**
   * Add workflow flow indicators to cumulative flow diagram
   */
  addWorkflowFlowIndicators(g, data, xScale, yScale, innerWidth, innerHeight) {
    // Calculate flow rates between statuses
    const statuses = Object.keys(data.cumulativeData);
    
    // Add flow rate annotations
    statuses.forEach((status, i) => {
      if (i < statuses.length - 1) {
        const currentData = data.cumulativeData[status];
        const nextData = data.cumulativeData[statuses[i + 1]];
        
        if (currentData && nextData) {
          const flowRate = this.calculateFlowRate(currentData, nextData);
          
          g.append('text')
            .attr('x', innerWidth - 200)
            .attr('y', 40 + i * 20)
            .style('font-size', '10px')
            .style('fill', '#6B7280')
            .text(`${status} → ${statuses[i + 1]}: ${flowRate.toFixed(1)}/day`);
        }
      }
    });
  }

  /**
   * Calculate flow rate between statuses
   */
  calculateFlowRate(fromData, toData) {
    if (!fromData || !toData || fromData.length < 2) return 0;
    
    const changes = [];
    for (let i = 1; i < fromData.length; i++) {
      const fromChange = fromData[i-1] - fromData[i];
      const toChange = toData[i] - toData[i-1];
      changes.push(Math.min(fromChange, toChange));
    }
    
    return d3.mean(changes) || 0;
  }

  /**
   * Save SVG to file
   */
  async saveSVGToFile(svgContent, filename) {
    try {
      const filePath = path.join(__dirname, '../../uploads/charts', filename);
      await fs.promises.mkdir(path.dirname(filePath), { recursive: true });
      await fs.promises.writeFile(filePath, svgContent);
      return filePath;
    } catch (error) {
      logger.error('Failed to save SVG to file:', error);
      throw error;
    }
  }

  /**
   * Convert SVG to PNG using external service
   */
  async convertSVGToPNG(svgContent, options = {}) {
    try {
      // This would typically use a service like puppeteer or sharp
      // For now, return the SVG content
      return svgContent;
    } catch (error) {
      logger.error('Failed to convert SVG to PNG:', error);
      throw error;
    }
  }

  /**
   * Health check
   */
  async healthCheck() {
    try {
      // Test D3 functionality
      const testData = {
        dates: ['2025-10-01', '2025-10-02'],
        remainingStoryPoints: [10, 5],
        idealRemaining: [10, 0],
        completedStoryPoints: [0, 5]
      };

      const testChart = await this.generateAdvancedBurndownChart(testData, { 
        width: 100, 
        height: 100 
      });

      return {
        status: 'healthy',
        service: 'D3Service',
        timestamp: new Date(),
        testGenerated: !!testChart.svg
      };
    } catch (error) {
      return {
        status: 'error',
        service: 'D3Service',
        error: error.message,
        timestamp: new Date()
      };
    }
  }
}

module.exports = new D3Service();
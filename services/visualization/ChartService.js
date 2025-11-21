const { createCanvas } = require('canvas');
const Chart = require('chart.js/auto');
require('chartjs-adapter-date-fns');
const ChartDataLabels = require('chartjs-plugin-datalabels');
const annotationPlugin = require('chartjs-plugin-annotation');
const logger = require('../../utils/logger');

// Register Chart.js plugins
Chart.register(ChartDataLabels, annotationPlugin);

/**
 * Chart.js Service for Server-side Chart Generation
 * Handles creation of various chart types for reports and exports
 */
class ChartService {
  constructor() {
    this.defaultOptions = {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'top',
        },
        title: {
          display: true,
          font: {
            size: 16,
            weight: 'bold'
          }
        }
      }
    };
  }

  /**
   * Generate burndown chart
   */
  async generateBurndownChart(data, options = {}) {
    try {
      const { width = 800, height = 600 } = options;
      const canvas = createCanvas(width, height);
      const ctx = canvas.getContext('2d');

      const chartConfig = {
        type: 'line',
        data: {
          labels: data.dates,
          datasets: [
            {
              label: 'Remaining Story Points',
              data: data.remainingStoryPoints,
              borderColor: 'rgb(255, 99, 132)',
              backgroundColor: 'rgba(255, 99, 132, 0.2)',
              tension: 0.1,
              fill: false
            },
            {
              label: 'Ideal Burndown',
              data: data.idealRemaining,
              borderColor: 'rgb(75, 192, 192)',
              backgroundColor: 'rgba(75, 192, 192, 0.2)',
              borderDash: [5, 5],
              tension: 0.1,
              fill: false
            },
            {
              label: 'Completed Story Points',
              data: data.completedStoryPoints,
              borderColor: 'rgb(54, 162, 235)',
              backgroundColor: 'rgba(54, 162, 235, 0.2)',
              tension: 0.1,
              fill: 'origin'
            }
          ]
        },
        options: {
          ...this.defaultOptions,
          plugins: {
            ...this.defaultOptions.plugins,
            title: {
              ...this.defaultOptions.plugins.title,
              text: options.title || 'Sprint Burndown Chart'
            },
            annotation: {
              annotations: {
                sprintEnd: {
                  type: 'line',
                  xMin: data.dates.length - 1,
                  xMax: data.dates.length - 1,
                  borderColor: 'rgb(255, 159, 64)',
                  borderWidth: 2,
                  borderDash: [10, 5],
                  label: {
                    content: 'Sprint End',
                    enabled: true,
                    position: 'top'
                  }
                }
              }
            }
          },
          scales: {
            x: {
              title: {
                display: true,
                text: 'Sprint Days'
              }
            },
            y: {
              title: {
                display: true,
                text: 'Story Points'
              },
              beginAtZero: true
            }
          }
        }
      };

      const chart = new Chart(ctx, chartConfig);
      
      // Return canvas buffer for export
      return {
        buffer: canvas.toBuffer('image/png'),
        canvas: canvas,
        chart: chart
      };
    } catch (error) {
      logger.error('Failed to generate burndown chart:', error);
      throw error;
    }
  }

  /**
   * Generate velocity trend chart
   */
  async generateVelocityChart(data, options = {}) {
    try {
      const { width = 800, height = 600 } = options;
      const canvas = createCanvas(width, height);
      const ctx = canvas.getContext('2d');

      const chartConfig = {
        type: 'bar',
        data: {
          labels: data.sprints,
          datasets: [
            {
              label: 'Planned Story Points',
              data: data.plannedStoryPoints,
              backgroundColor: 'rgba(255, 206, 86, 0.7)',
              borderColor: 'rgba(255, 206, 86, 1)',
              borderWidth: 1
            },
            {
              label: 'Completed Story Points',
              data: data.completedStoryPoints,
              backgroundColor: 'rgba(75, 192, 192, 0.7)',
              borderColor: 'rgba(75, 192, 192, 1)',
              borderWidth: 1
            },
            {
              label: 'Average Velocity',
              data: Array(data.sprints.length).fill(data.averageVelocity),
              type: 'line',
              borderColor: 'rgba(255, 99, 132, 1)',
              backgroundColor: 'rgba(255, 99, 132, 0.2)',
              borderWidth: 2,
              borderDash: [5, 5],
              pointBackgroundColor: 'rgba(255, 99, 132, 1)',
              tension: 0
            }
          ]
        },
        options: {
          ...this.defaultOptions,
          plugins: {
            ...this.defaultOptions.plugins,
            title: {
              ...this.defaultOptions.plugins.title,
              text: options.title || 'Team Velocity Trends'
            },
            datalabels: {
              display: function(context) {
                return context.datasetIndex < 2; // Only show labels for bar charts
              },
              anchor: 'end',
              align: 'top',
              formatter: (value) => value,
              font: {
                weight: 'bold'
              }
            }
          },
          scales: {
            x: {
              title: {
                display: true,
                text: 'Sprints'
              }
            },
            y: {
              title: {
                display: true,
                text: 'Story Points'
              },
              beginAtZero: true
            }
          }
        }
      };

      const chart = new Chart(ctx, chartConfig);
      
      return {
        buffer: canvas.toBuffer('image/png'),
        canvas: canvas,
        chart: chart
      };
    } catch (error) {
      logger.error('Failed to generate velocity chart:', error);
      throw error;
    }
  }

  /**
   * Generate cycle time chart
   */
  async generateCycleTimeChart(data, options = {}) {
    try {
      const { width = 800, height = 600 } = options;
      const canvas = createCanvas(width, height);
      const ctx = canvas.getContext('2d');

      const chartConfig = {
        type: 'line',
        data: {
          labels: data.dates,
          datasets: [
            {
              label: 'Average Cycle Time',
              data: data.avgCycleTime,
              borderColor: 'rgb(153, 102, 255)',
              backgroundColor: 'rgba(153, 102, 255, 0.2)',
              tension: 0.1,
              fill: false
            },
            {
              label: 'Average Lead Time',
              data: data.avgLeadTime,
              borderColor: 'rgb(255, 159, 64)',
              backgroundColor: 'rgba(255, 159, 64, 0.2)',
              tension: 0.1,
              fill: false
            }
          ]
        },
        options: {
          ...this.defaultOptions,
          plugins: {
            ...this.defaultOptions.plugins,
            title: {
              ...this.defaultOptions.plugins.title,
              text: options.title || 'Cycle Time and Lead Time Trends'
            }
          },
          scales: {
            x: {
              title: {
                display: true,
                text: 'Date'
              }
            },
            y: {
              title: {
                display: true,
                text: 'Days'
              },
              beginAtZero: true
            }
          }
        }
      };

      const chart = new Chart(ctx, chartConfig);
      
      return {
        buffer: canvas.toBuffer('image/png'),
        canvas: canvas,
        chart: chart
      };
    } catch (error) {
      logger.error('Failed to generate cycle time chart:', error);
      throw error;
    }
  }

  /**
   * Generate task distribution pie chart
   */
  async generateTaskDistributionChart(data, options = {}) {
    try {
      const { width = 600, height = 600 } = options;
      const canvas = createCanvas(width, height);
      const ctx = canvas.getContext('2d');

      const labels = Object.keys(data.byStatus);
      const values = Object.values(data.byStatus).map(item => item.count);
      const colors = [
        'rgba(255, 99, 132, 0.8)',
        'rgba(54, 162, 235, 0.8)',
        'rgba(255, 205, 86, 0.8)',
        'rgba(75, 192, 192, 0.8)',
        'rgba(153, 102, 255, 0.8)',
        'rgba(255, 159, 64, 0.8)'
      ];

      const chartConfig = {
        type: 'pie',
        data: {
          labels: labels,
          datasets: [{
            data: values,
            backgroundColor: colors.slice(0, labels.length),
            borderColor: colors.slice(0, labels.length).map(color => color.replace('0.8', '1')),
            borderWidth: 2
          }]
        },
        options: {
          ...this.defaultOptions,
          plugins: {
            ...this.defaultOptions.plugins,
            title: {
              ...this.defaultOptions.plugins.title,
              text: options.title || 'Task Distribution by Status'
            },
            datalabels: {
              display: true,
              formatter: (value, context) => {
                const total = context.dataset.data.reduce((sum, val) => sum + val, 0);
                const percentage = ((value / total) * 100).toFixed(1);
                return `${percentage}%`;
              },
              color: 'white',
              font: {
                weight: 'bold',
                size: 12
              }
            }
          }
        }
      };

      const chart = new Chart(ctx, chartConfig);
      
      return {
        buffer: canvas.toBuffer('image/png'),
        canvas: canvas,
        chart: chart
      };
    } catch (error) {
      logger.error('Failed to generate task distribution chart:', error);
      throw error;
    }
  }

  /**
   * Generate team performance radar chart
   */
  async generateTeamPerformanceChart(data, options = {}) {
    try {
      const { width = 600, height = 600 } = options;
      const canvas = createCanvas(width, height);
      const ctx = canvas.getContext('2d');

      const datasets = data.members.map((member, index) => {
        const colors = [
          'rgba(255, 99, 132, 0.6)',
          'rgba(54, 162, 235, 0.6)',
          'rgba(255, 205, 86, 0.6)',
          'rgba(75, 192, 192, 0.6)',
          'rgba(153, 102, 255, 0.6)'
        ];
        
        return {
          label: member.name,
          data: [
            member.tasksCompleted,
            member.storyPointsCompleted,
            member.productivity,
            member.activeDays
          ],
          backgroundColor: colors[index % colors.length],
          borderColor: colors[index % colors.length].replace('0.6', '1'),
          borderWidth: 2
        };
      });

      const chartConfig = {
        type: 'radar',
        data: {
          labels: ['Tasks Completed', 'Story Points', 'Productivity', 'Active Days'],
          datasets: datasets
        },
        options: {
          ...this.defaultOptions,
          plugins: {
            ...this.defaultOptions.plugins,
            title: {
              ...this.defaultOptions.plugins.title,
              text: options.title || 'Team Performance Comparison'
            }
          },
          scales: {
            r: {
              beginAtZero: true,
              pointLabels: {
                font: {
                  size: 12
                }
              }
            }
          }
        }
      };

      const chart = new Chart(ctx, chartConfig);
      
      return {
        buffer: canvas.toBuffer('image/png'),
        canvas: canvas,
        chart: chart
      };
    } catch (error) {
      logger.error('Failed to generate team performance chart:', error);
      throw error;
    }
  }

  /**
   * Generate cumulative flow diagram
   */
  async generateCumulativeFlowChart(data, options = {}) {
    try {
      const { width = 800, height = 600 } = options;
      const canvas = createCanvas(width, height);
      const ctx = canvas.getContext('2d');

      // Prepare stacked area chart data
      const statuses = ['To Do', 'In Progress', 'Review', 'Done'];
      const colors = [
        'rgba(255, 99, 132, 0.7)',
        'rgba(255, 205, 86, 0.7)', 
        'rgba(54, 162, 235, 0.7)',
        'rgba(75, 192, 192, 0.7)'
      ];

      const datasets = statuses.map((status, index) => ({
        label: status,
        data: data.cumulativeData[status] || [],
        backgroundColor: colors[index],
        borderColor: colors[index].replace('0.7', '1'),
        borderWidth: 1,
        fill: index === 0 ? 'origin' : `-${index}`
      }));

      const chartConfig = {
        type: 'line',
        data: {
          labels: data.dates,
          datasets: datasets
        },
        options: {
          ...this.defaultOptions,
          plugins: {
            ...this.defaultOptions.plugins,
            title: {
              ...this.defaultOptions.plugins.title,
              text: options.title || 'Cumulative Flow Diagram'
            }
          },
          scales: {
            x: {
              title: {
                display: true,
                text: 'Date'
              }
            },
            y: {
              title: {
                display: true,
                text: 'Number of Tasks'
              },
              stacked: true,
              beginAtZero: true
            }
          },
          elements: {
            line: {
              tension: 0.2
            }
          }
        }
      };

      const chart = new Chart(ctx, chartConfig);
      
      return {
        buffer: canvas.toBuffer('image/png'),
        canvas: canvas,
        chart: chart
      };
    } catch (error) {
      logger.error('Failed to generate cumulative flow chart:', error);
      throw error;
    }
  }

  /**
   * Generate dashboard summary chart
   */
  async generateDashboardSummaryChart(data, options = {}) {
    try {
      const { width = 1000, height = 600 } = options;
      const canvas = createCanvas(width, height);
      const ctx = canvas.getContext('2d');

      const chartConfig = {
        type: 'bar',
        data: {
          labels: data.projects.map(p => p.name),
          datasets: [
            {
              label: 'Completion Rate (%)',
              data: data.projects.map(p => p.completionRate),
              backgroundColor: 'rgba(75, 192, 192, 0.7)',
              borderColor: 'rgba(75, 192, 192, 1)',
              borderWidth: 1,
              yAxisID: 'percentage'
            },
            {
              label: 'Total Story Points',
              data: data.projects.map(p => p.totalStoryPoints),
              backgroundColor: 'rgba(255, 99, 132, 0.7)',
              borderColor: 'rgba(255, 99, 132, 1)',
              borderWidth: 1,
              yAxisID: 'points'
            }
          ]
        },
        options: {
          ...this.defaultOptions,
          plugins: {
            ...this.defaultOptions.plugins,
            title: {
              ...this.defaultOptions.plugins.title,
              text: options.title || 'Project Overview Dashboard'
            }
          },
          scales: {
            x: {
              title: {
                display: true,
                text: 'Projects'
              }
            },
            percentage: {
              type: 'linear',
              display: true,
              position: 'left',
              title: {
                display: true,
                text: 'Completion Rate (%)'
              },
              max: 100,
              beginAtZero: true
            },
            points: {
              type: 'linear',
              display: true,
              position: 'right',
              title: {
                display: true,
                text: 'Story Points'
              },
              beginAtZero: true,
              grid: {
                drawOnChartArea: false
              }
            }
          }
        }
      };

      const chart = new Chart(ctx, chartConfig);
      
      return {
        buffer: canvas.toBuffer('image/png'),
        canvas: canvas,
        chart: chart
      };
    } catch (error) {
      logger.error('Failed to generate dashboard summary chart:', error);
      throw error;
    }
  }

  /**
   * Generate multiple charts for comprehensive report
   */
  async generateReportCharts(reportData, options = {}) {
    try {
      const charts = {};

      // Generate burndown chart if data available
      if (reportData.burndown) {
        charts.burndown = await this.generateBurndownChart(reportData.burndown, {
          title: 'Sprint Burndown Chart',
          ...options
        });
      }

      // Generate velocity chart if data available
      if (reportData.velocity) {
        charts.velocity = await this.generateVelocityChart(reportData.velocity, {
          title: 'Team Velocity Trends',
          ...options
        });
      }

      // Generate cycle time chart if data available
      if (reportData.cycleTime) {
        charts.cycleTime = await this.generateCycleTimeChart(reportData.cycleTime, {
          title: 'Cycle Time Analysis',
          ...options
        });
      }

      // Generate task distribution if data available
      if (reportData.tasks) {
        charts.taskDistribution = await this.generateTaskDistributionChart(reportData.tasks, {
          title: 'Task Distribution',
          ...options
        });
      }

      // Generate team performance if data available
      if (reportData.teamPerformance) {
        charts.teamPerformance = await this.generateTeamPerformanceChart(reportData.teamPerformance, {
          title: 'Team Performance Analysis',
          ...options
        });
      }

      // Generate cumulative flow if data available
      if (reportData.cumulativeFlow) {
        charts.cumulativeFlow = await this.generateCumulativeFlowChart(reportData.cumulativeFlow, {
          title: 'Cumulative Flow Diagram',
          ...options
        });
      }

      return charts;
    } catch (error) {
      logger.error('Failed to generate report charts:', error);
      throw error;
    }
  }

  /**
   * Cleanup chart resources
   */
  cleanup(chartResult) {
    if (chartResult && chartResult.chart) {
      chartResult.chart.destroy();
    }
  }

  /**
   * Get chart as base64 string
   */
  getChartAsBase64(chartResult) {
    if (chartResult && chartResult.canvas) {
      return chartResult.canvas.toDataURL();
    }
    return null;
  }

  /**
   * Health check
   */
  async healthCheck() {
    try {
      // Test chart generation with minimal data
      const testData = {
        dates: ['Day 1', 'Day 2'],
        remainingStoryPoints: [10, 5],
        completedStoryPoints: [0, 5],
        idealRemaining: [10, 0]
      };

      const testChart = await this.generateBurndownChart(testData, { width: 100, height: 100 });
      this.cleanup(testChart);

      return {
        status: 'healthy',
        service: 'ChartService',
        timestamp: new Date()
      };
    } catch (error) {
      return {
        status: 'error',
        service: 'ChartService',
        error: error.message,
        timestamp: new Date()
      };
    }
  }
}

module.exports = new ChartService();
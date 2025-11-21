const logger = require('../../utils/logger');

/**
 * Chart Configuration Service
 * Provides Chart.js configurations for frontend rendering
 */
class ChartConfigService {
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
   * Generate burndown chart configuration
   */
  generateBurndownChartConfig(data, options = {}) {
    try {
      return {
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
              fill: false,
              pointRadius: 4,
              pointHoverRadius: 6
            },
            {
              label: 'Ideal Burndown',
              data: data.idealRemaining,
              borderColor: 'rgb(75, 192, 192)',
              backgroundColor: 'rgba(75, 192, 192, 0.2)',
              borderDash: [5, 5],
              tension: 0.1,
              fill: false,
              pointRadius: 3,
              pointHoverRadius: 5
            },
            {
              label: 'Completed Story Points',
              data: data.completedStoryPoints,
              borderColor: 'rgb(54, 162, 235)',
              backgroundColor: 'rgba(54, 162, 235, 0.2)',
              tension: 0.1,
              fill: 'origin',
              pointRadius: 4,
              pointHoverRadius: 6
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
              },
              grid: {
                display: true
              }
            },
            y: {
              title: {
                display: true,
                text: 'Story Points'
              },
              beginAtZero: true,
              grid: {
                display: true
              }
            }
          },
          interaction: {
            intersect: false,
            mode: 'index'
          }
        }
      };
    } catch (error) {
      logger.error('Failed to generate burndown chart config:', error);
      throw error;
    }
  }

  /**
   * Generate velocity chart configuration
   */
  generateVelocityChartConfig(data, options = {}) {
    try {
      return {
        type: 'bar',
        data: {
          labels: data.sprints,
          datasets: [
            {
              label: 'Planned Story Points',
              data: data.plannedStoryPoints,
              backgroundColor: 'rgba(255, 206, 86, 0.7)',
              borderColor: 'rgba(255, 206, 86, 1)',
              borderWidth: 1,
              barPercentage: 0.8,
              categoryPercentage: 0.9
            },
            {
              label: 'Completed Story Points',
              data: data.completedStoryPoints,
              backgroundColor: 'rgba(75, 192, 192, 0.7)',
              borderColor: 'rgba(75, 192, 192, 1)',
              borderWidth: 1,
              barPercentage: 0.8,
              categoryPercentage: 0.9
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
              tension: 0,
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
              text: options.title || 'Team Velocity Trends'
            },
            tooltip: {
              callbacks: {
                afterLabel: function(context) {
                  if (context.datasetIndex < 2) {
                    const planned = data.plannedStoryPoints[context.dataIndex];
                    const completed = data.completedStoryPoints[context.dataIndex];
                    const percentage = planned > 0 ? ((completed / planned) * 100).toFixed(1) : 0;
                    return `Completion: ${percentage}%`;
                  }
                  return '';
                }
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
    } catch (error) {
      logger.error('Failed to generate velocity chart config:', error);
      throw error;
    }
  }

  /**
   * Generate cycle time chart configuration
   */
  generateCycleTimeChartConfig(data, options = {}) {
    try {
      return {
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
              fill: false,
              pointRadius: 4,
              pointHoverRadius: 6
            },
            {
              label: 'Average Lead Time',
              data: data.avgLeadTime,
              borderColor: 'rgb(255, 159, 64)',
              backgroundColor: 'rgba(255, 159, 64, 0.2)',
              tension: 0.1,
              fill: false,
              pointRadius: 4,
              pointHoverRadius: 6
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
              },
              type: 'time',
              time: {
                displayFormats: {
                  day: 'MMM DD'
                }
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
    } catch (error) {
      logger.error('Failed to generate cycle time chart config:', error);
      throw error;
    }
  }

  /**
   * Generate task distribution pie chart configuration
   */
  generateTaskDistributionChartConfig(data, options = {}) {
    try {
      const labels = Object.keys(data.byStatus);
      const values = Object.values(data.byStatus).map(item => 
        typeof item === 'object' ? item.count : item
      );
      const colors = [
        'rgba(255, 99, 132, 0.8)',
        'rgba(54, 162, 235, 0.8)',
        'rgba(255, 205, 86, 0.8)',
        'rgba(75, 192, 192, 0.8)',
        'rgba(153, 102, 255, 0.8)',
        'rgba(255, 159, 64, 0.8)'
      ];

      return {
        type: 'pie',
        data: {
          labels: labels,
          datasets: [{
            data: values,
            backgroundColor: colors.slice(0, labels.length),
            borderColor: colors.slice(0, labels.length).map(color => color.replace('0.8', '1')),
            borderWidth: 2,
            hoverOffset: 4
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
            tooltip: {
              callbacks: {
                label: function(context) {
                  const total = context.dataset.data.reduce((sum, val) => sum + val, 0);
                  const percentage = ((context.parsed / total) * 100).toFixed(1);
                  return `${context.label}: ${context.parsed} (${percentage}%)`;
                }
              }
            }
          }
        }
      };
    } catch (error) {
      logger.error('Failed to generate task distribution chart config:', error);
      throw error;
    }
  }

  /**
   * Generate team performance radar chart configuration
   */
  generateTeamPerformanceChartConfig(data, options = {}) {
    try {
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
            member.tasksCompleted || 0,
            member.storyPointsCompleted || 0,
            member.productivity || 0,
            member.activeDays || 0
          ],
          backgroundColor: colors[index % colors.length],
          borderColor: colors[index % colors.length].replace('0.6', '1'),
          borderWidth: 2,
          pointRadius: 4,
          pointHoverRadius: 6
        };
      });

      return {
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
              },
              grid: {
                color: 'rgba(0, 0, 0, 0.1)'
              },
              angleLines: {
                color: 'rgba(0, 0, 0, 0.1)'
              }
            }
          }
        }
      };
    } catch (error) {
      logger.error('Failed to generate team performance chart config:', error);
      throw error;
    }
  }

  /**
   * Generate cumulative flow diagram configuration
   */
  generateCumulativeFlowChartConfig(data, options = {}) {
    try {
      const statuses = Object.keys(data.cumulativeData || {});
      const colors = [
        'rgba(255, 99, 132, 0.7)',
        'rgba(255, 205, 86, 0.7)', 
        'rgba(54, 162, 235, 0.7)',
        'rgba(75, 192, 192, 0.7)',
        'rgba(153, 102, 255, 0.7)',
        'rgba(255, 159, 64, 0.7)'
      ];

      const datasets = statuses.map((status, index) => ({
        label: status,
        data: data.cumulativeData[status] || [],
        backgroundColor: colors[index % colors.length],
        borderColor: colors[index % colors.length].replace('0.7', '1'),
        borderWidth: 1,
        fill: index === 0 ? 'origin' : `-${index}`,
        tension: 0.2,
        pointRadius: 2,
        pointHoverRadius: 4
      }));

      return {
        type: 'line',
        data: {
          labels: data.dates || [],
          datasets: datasets
        },
        options: {
          ...this.defaultOptions,
          plugins: {
            ...this.defaultOptions.plugins,
            title: {
              ...this.defaultOptions.plugins.title,
              text: options.title || 'Cumulative Flow Diagram'
            },
            tooltip: {
              mode: 'index',
              intersect: false
            }
          },
          scales: {
            x: {
              title: {
                display: true,
                text: 'Date'
              },
              type: 'time',
              time: {
                displayFormats: {
                  day: 'MMM DD'
                }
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
    } catch (error) {
      logger.error('Failed to generate cumulative flow chart config:', error);
      throw error;
    }
  }

  /**
   * Generate dashboard summary chart configuration
   */
  generateDashboardSummaryChartConfig(data, options = {}) {
    try {
      const projects = data.projects || [];
      
      return {
        type: 'bar',
        data: {
          labels: projects.map(p => p.name),
          datasets: [
            {
              label: 'Completion Rate (%)',
              data: projects.map(p => p.completionRate || 0),
              backgroundColor: 'rgba(75, 192, 192, 0.7)',
              borderColor: 'rgba(75, 192, 192, 1)',
              borderWidth: 1,
              yAxisID: 'percentage'
            },
            {
              label: 'Total Story Points',
              data: projects.map(p => p.totalStoryPoints || 0),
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
    } catch (error) {
      logger.error('Failed to generate dashboard summary chart config:', error);
      throw error;
    }
  }

  /**
   * Generate multiple chart configurations for comprehensive report
   */
  generateReportChartConfigs(reportData, options = {}) {
    try {
      const configs = {};

      // Generate chart configs for available data
      if (reportData.burndown) {
        configs.burndown = this.generateBurndownChartConfig(reportData.burndown, {
          title: 'Sprint Burndown Chart',
          ...options
        });
      }

      if (reportData.velocity) {
        configs.velocity = this.generateVelocityChartConfig(reportData.velocity, {
          title: 'Team Velocity Trends',
          ...options
        });
      }

      if (reportData.cycleTime) {
        configs.cycleTime = this.generateCycleTimeChartConfig(reportData.cycleTime, {
          title: 'Cycle Time Analysis',
          ...options
        });
      }

      if (reportData.tasks) {
        configs.taskDistribution = this.generateTaskDistributionChartConfig(reportData.tasks, {
          title: 'Task Distribution',
          ...options
        });
      }

      if (reportData.teamPerformance) {
        configs.teamPerformance = this.generateTeamPerformanceChartConfig(reportData.teamPerformance, {
          title: 'Team Performance Analysis',
          ...options
        });
      }

      if (reportData.cumulativeFlow) {
        configs.cumulativeFlow = this.generateCumulativeFlowChartConfig(reportData.cumulativeFlow, {
          title: 'Cumulative Flow Diagram',
          ...options
        });
      }

      if (reportData.dashboard) {
        configs.dashboard = this.generateDashboardSummaryChartConfig(reportData.dashboard, {
          title: 'Project Overview',
          ...options
        });
      }

      return configs;
    } catch (error) {
      logger.error('Failed to generate report chart configs:', error);
      throw error;
    }
  }

  /**
   * Get available chart types
   */
  getAvailableChartTypes() {
    return [
      'burndown',
      'velocity',
      'cycleTime',
      'taskDistribution',
      'teamPerformance',
      'cumulativeFlow',
      'dashboard'
    ];
  }

  /**
   * Get chart color schemes
   */
  getColorSchemes() {
    return {
      default: [
        'rgba(255, 99, 132, 0.8)',
        'rgba(54, 162, 235, 0.8)',
        'rgba(255, 205, 86, 0.8)',
        'rgba(75, 192, 192, 0.8)',
        'rgba(153, 102, 255, 0.8)',
        'rgba(255, 159, 64, 0.8)'
      ],
      professional: [
        'rgba(31, 119, 180, 0.8)',
        'rgba(255, 127, 14, 0.8)',
        'rgba(44, 160, 44, 0.8)',
        'rgba(214, 39, 40, 0.8)',
        'rgba(148, 103, 189, 0.8)',
        'rgba(140, 86, 75, 0.8)'
      ],
      pastel: [
        'rgba(174, 199, 232, 0.8)',
        'rgba(255, 187, 120, 0.8)',
        'rgba(152, 223, 138, 0.8)',
        'rgba(255, 152, 150, 0.8)',
        'rgba(197, 176, 213, 0.8)',
        'rgba(196, 156, 148, 0.8)'
      ]
    };
  }

  /**
   * Health check
   */
  async healthCheck() {
    try {
      // Test configuration generation with minimal data
      const testData = {
        dates: ['Day 1', 'Day 2'],
        remainingStoryPoints: [10, 5],
        completedStoryPoints: [0, 5],
        idealRemaining: [10, 0]
      };

      const testConfig = this.generateBurndownChartConfig(testData);
      
      return {
        status: 'healthy',
        service: 'ChartConfigService',
        configGenerated: !!testConfig,
        availableChartTypes: this.getAvailableChartTypes().length,
        timestamp: new Date()
      };
    } catch (error) {
      return {
        status: 'error',
        service: 'ChartConfigService',
        error: error.message,
        timestamp: new Date()
      };
    }
  }
}

module.exports = new ChartConfigService();
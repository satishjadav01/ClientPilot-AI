from fastapi import APIRouter

from app.services.agent_orchestrator import (
    AGENT_DEFINITIONS,
    AgentDefinition,
    AgentExecuteRequest,
    AgentExecuteResponse,
    execute_specialized_agent,
)
from app.services.client_recommendation_engine import (
    RecommendationRequest,
    RecommendationResponse,
    generate_client_recommendations,
)
from app.services.company_research_agent import (
    CompanyResearchRequest,
    CompanyResearchResponse,
    run_company_research_agent,
)

router = APIRouter(prefix="/api/v1/agents", tags=["ai-agents"])


@router.get("/configs", response_model=list[AgentDefinition])
async def list_agent_configs() -> list[AgentDefinition]:
    return list(AGENT_DEFINITIONS.values())


@router.post("/execute", response_model=AgentExecuteResponse)
async def run_agent(payload: AgentExecuteRequest) -> AgentExecuteResponse:
    return await execute_specialized_agent(payload)


@router.post("/company-research", response_model=CompanyResearchResponse)
async def research_company(payload: CompanyResearchRequest) -> CompanyResearchResponse:
    return await run_company_research_agent(payload)


@router.post("/recommendations/generate", response_model=RecommendationResponse)
async def generate_recommendations(payload: RecommendationRequest) -> RecommendationResponse:
    return await generate_client_recommendations(payload)

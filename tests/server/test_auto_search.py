import pytest

from orion.server.auto_search import search_query


@pytest.mark.parametrize(
    "text", ["who is google ceo", "can you tell me who steven hawkin is"]
)
def test_factual_questions_are_searched(text):
    assert search_query(text)


@pytest.mark.parametrize(
    "text", ["what can you do give me a summary", "no he is not", "what is my name"]
)
def test_chat_and_personal_messages_stay_local(text):
    assert not search_query(text)
